import React from 'react';
export function renderCopy(text:string){return text.split(/(\[[^\]]+\]\([^)]*\)|\*\*[^*]+\*\*)/g).map((part,i)=>{const link=part.match(/^\[([^\]]+)\]\(([^)]*)\)$/);if(link)return <a key={i} href={link[2]}>{link[1]}</a>;const bold=part.match(/^\*\*(.+)\*\*$/);return bold?<strong key={i}>{bold[1]}</strong>:part})}
