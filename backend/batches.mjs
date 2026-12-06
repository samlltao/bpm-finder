import { sessionAccount } from './auth.mjs';
import { accountJson, accountError, activePlus, sameOrigin, readAccountJson, uuidPattern } from './account-data.mjs';

const plusSql = `EXISTS (SELECT 1 FROM subscriptions WHERE account_id = ? AND tier_id IN ('plus','plus-year') AND status='active' AND current_period_end > unixepoch())`;
async function rate(db, account, scope) {
  const now = Math.floor(Date.now()/1000), window = Math.floor(now/60)*60;
  const row = await db.prepare(`INSERT INTO rate_limits(scope,subject_key,window_start,count,expires_at) VALUES(?,?,?,1,?) ON CONFLICT(scope,subject_key,window_start) DO UPDATE SET count=count+1 WHERE count < 30 RETURNING count`).bind(`batch_${scope}`, account, window, window+86400).first();
  return Boolean(row);
}
async function body(request, expected) {
  const result=await readAccountJson(request);
  if(result.tooLarge) return { error: accountError('body_too_large',413) };
  const d=result.data;
  if(!d || typeof d!=='object' || Array.isArray(d) || Object.keys(d).length!==expected.length || !expected.every(k=>Object.hasOwn(d,k))) return { error: accountError(expected[0]==='batch_id'&&expected.length===2&&Object.hasOwn(d??{},'file_count')?'invalid_batch':'invalid_export',400) };
  return {data:d};
}
async function authorize(request, db, account) {
  const parsed=await body(request,['batch_id','file_count']); if(parsed.error) return parsed.error;
  const {batch_id,file_count}=parsed.data;
  if(typeof batch_id!=='string'||!uuidPattern.test(batch_id)||!Number.isInteger(file_count)||file_count<1||file_count>500) return accountError('invalid_batch',400);
  if(!await rate(db,account,'authorize')) return accountError('rate_limited',429);
  const now=Math.floor(Date.now()/1000), id=batch_id.toLowerCase(), expires=now+86400;
  const [access] = await db.batch([
    db.prepare(`SELECT ${plusSql} AS allowed`).bind(account),
    db.prepare(`INSERT INTO batches(account_id,batch_id,file_count,expires_at) SELECT ?,?,?,? WHERE ${plusSql} ON CONFLICT(account_id,batch_id) DO NOTHING`).bind(account,id,file_count,expires,account),
  ]);
  if(!access.results[0].allowed) return accountError('plus_required',403);
  const row=await db.prepare('SELECT file_count,expires_at FROM batches WHERE account_id=? AND batch_id=?').bind(account,id).first();
  if(!row) return accountError('database_unavailable',503);
  if(row.expires_at<=now) return accountError('batch_expired',409);
  if(row.file_count!==file_count) return accountError('batch_id_conflict',409);
  return accountJson({batch_id:id,file_count:row.file_count});
}
async function exportBatch(request, db, account) {
  const parsed=await body(request,['batch_id','export_request_id']); if(parsed.error) return parsed.error;
  const {batch_id,export_request_id}=parsed.data;
  if(typeof batch_id!=='string'||!uuidPattern.test(batch_id)||typeof export_request_id!=='string'||!uuidPattern.test(export_request_id)) return accountError('invalid_export',400);
  if(!await rate(db,account,'export')) return accountError('rate_limited',429);
  const now=Math.floor(Date.now()/1000), bid=batch_id.toLowerCase(), rid=export_request_id.toLowerCase();
  const month=new Date().toISOString().slice(0,7);
  const existing=await db.prepare('SELECT batch_id FROM batch_exports WHERE account_id=? AND export_request_id=?').bind(account,rid).first();
  if(existing && existing.batch_id!==bid) return accountError('export_id_conflict',409);
  const [access] = await db.batch([
    db.prepare(`SELECT ${plusSql} AS allowed`).bind(account),
    db.prepare(`INSERT INTO batch_exports(account_id,export_request_id,batch_id,month_utc,authorized_at) SELECT ?,?,?,?,? WHERE ${plusSql} AND EXISTS(SELECT 1 FROM batches b WHERE b.account_id=? AND b.batch_id=? AND b.expires_at>?) AND (SELECT COUNT(*) FROM batch_exports WHERE account_id=? AND month_utc=?)<300 ON CONFLICT(account_id,export_request_id) DO NOTHING`).bind(account,rid,bid,month,now,account,account,bid,now,account,month),
  ]);
  if(!access.results[0].allowed) return accountError('plus_required',403);
  const batch=await db.prepare('SELECT expires_at FROM batches WHERE account_id=? AND batch_id=?').bind(account,bid).first();
  if(!batch) return accountError('batch_not_found',404);
  if(batch.expires_at<=now) return accountError('batch_expired',409);
  const saved=await db.prepare('SELECT batch_id FROM batch_exports WHERE account_id=? AND export_request_id=?').bind(account,rid).first();
  if(!saved) {
    const count=await db.prepare('SELECT COUNT(*) AS n FROM batch_exports WHERE account_id=? AND month_utc=?').bind(account,month).first();
    return Number(count.n)>=300 ? accountError('monthly_export_limit',429) : accountError('database_unavailable',503);
  }
  if(saved.batch_id!==bid) return accountError('export_id_conflict',409);
  return accountJson({batch_id:bid,export_request_id:rid,authorized:true});
}
export async function handleBatches(request,env) {
  const path=new URL(request.url).pathname;
  if(path!=='/api/batches/authorize'&&path!=='/api/batches/export') return accountError('not_found',404);
  if(request.method!=='POST') return accountError('method_not_allowed',405,{Allow:'POST'});
  if(!sameOrigin(request)) return accountError('invalid_origin',403);
  try {
    const account=await sessionAccount(request,env);
    if(!account) return accountError('sign_in_required',401);
    return path.endsWith('/authorize') ? await authorize(request,env.DB,account) : await exportBatch(request,env.DB,account);
  } catch(error) { console.error('Batch operation failed',error?.name); return accountError('database_unavailable',503); }
}
