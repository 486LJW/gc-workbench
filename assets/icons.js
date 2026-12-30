// 本地矢量图形。各自使用独立渐变，筛选和重绘不依赖工具在列表中的序号。
const icons={
  calendar:['#53c5ff','#1666f5',
    '<rect x="9" y="11" width="30" height="28" rx="6"/><path d="M9 19h30" stroke="currentColor" stroke-width="2"/><path d="M17 9v6m14-6v6" stroke="white" stroke-width="3.5"/><path d="m17.8 28 4.4 4.2 8.6-8.4" stroke="currentColor" fill="none" stroke-width="3.4"/>'],
  signin:['#57e59d','#08ac68',
    '<rect x="10" y="10" width="26" height="30" rx="5" opacity=".96"/><rect x="17" y="8" width="12" height="6" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M16 20h12m-12 5h7m-7 5h4" stroke="currentColor" stroke-width="2.3"/><circle cx="33.5" cy="32.5" r="9.6" stroke="currentColor" stroke-width="2"/><path d="m29 32 3.3 3.4 5.6-6" stroke="currentColor" fill="none" stroke-width="2.5"/>'],
  dashboard:['#ffcb57','#ff8220',
    '<rect x="9" y="23" width="7.5" height="14" rx="2.5" opacity=".67"/><rect x="20.25" y="15.5" width="7.5" height="21.5" rx="2.5" opacity=".85"/><rect x="31.5" y="8" width="7.5" height="29" rx="2.5"/>'],
  event:['#c197ff','#8050ee',
    '<rect x="9" y="12" width="23" height="27" rx="4" opacity=".5" transform="rotate(-10 20 25)"/><rect x="15" y="8" width="24" height="30" rx="4"/><rect x="19" y="12" width="16" height="11" rx="2" fill="currentColor"/><path d="m20 21 5-5 3 3 3-2.5 3.7 4.5z" opacity=".75"/><path d="M20 28h14m-14 5h8" stroke="currentColor" stroke-width="2.3"/>'],
  room:['#ff96ac','#fa355c',
    '<ellipse cx="24" cy="38" rx="13" ry="3.4" opacity=".38"/><path fill-rule="evenodd" d="M24 7a13 13 0 0 1 13 13c0 7.9-10.6 17.5-12.1 18.5a1.6 1.6 0 0 1-1.8 0C21.6 37.5 11 27.9 11 20A13 13 0 0 1 24 7Zm0 7.7a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 1 0 0-10.6"/>'],
  layout:['#55deef','#009cbf',
    '<g fill="none" stroke="white" stroke-width="2.9"><rect x="10" y="10" width="28" height="28" rx="3.8"/><path d="M21 10v12m0 8v8m0-16h8m6 0h3M10 27h4"/></g><path d="M11 13q0-2 2-2h7v15h-9zm12 10h14v12q0 2-2 2H23z" opacity=".32"/>'],
  schedule:['#818bff','#5144da',
    '<rect x="8" y="10" width="27" height="26" rx="5" opacity=".95"/><path d="M9 18h25m-19 6h2m5 0h2m-9 6h2" stroke="currentColor" stroke-width="2.5"/><path d="M15 8v5m12-5v5" stroke="white" stroke-width="3"/><circle cx="32" cy="31" r="10" stroke="currentColor" stroke-width="2"/><path d="M32 26v5l4 2" fill="none" stroke="currentColor" stroke-width="2.5"/>'],
  training:['#54d9d3','#00a68c',
    '<path d="M24 28 6 19l18-9 18 9z" stroke="white" stroke-width="2"/><path d="m12 25 12 6 12-6v7q-12 9-24 0z" opacity=".78"/><path d="M41 20v11" fill="none" stroke="white" stroke-width="2.3"/>'],
  member:['#67bfff','#2b6ce9',
    '<path d="M8 15q0-4 4-4h8l4 4h12q4 0 4 4v15q0 4-4 4H12q-4 0-4-4z" opacity=".6"/><rect x="8" y="17" width="32" height="21" rx="4"/><circle cx="24" cy="24" r="4" fill="currentColor"/><path d="M16 34q1-5 8-5t8 5z" fill="currentColor"/>'],
  cert:['#ffbf4b','#f36126',
    '<path d="m14 25-4 14 7-2 4 5 4-13 4 13 4-5 7 2-6-15z" opacity=".76"/><circle cx="24" cy="19" r="13" stroke="currentColor" stroke-width="2"/><path d="m24 11 2.6 5.2 5.7.8-4.1 4.1 1 5.6-5.2-2.6-5.2 2.6 1-5.6-4.1-4.1 5.7-.8z" fill="currentColor"/>'],
  inventory:['#ffbb6a','#ea7623',
    '<path d="m24 7 15 8-15 8-15-8Z"/><path d="m8.5 17.8 14 7.5v16l-14-8Z" opacity=".85"/><path d="m39.5 17.8-14 7.5v16l14-8Z" opacity=".63"/><path d="m16 11 15 8v6" fill="none" stroke="currentColor" stroke-width="2.3"/>'],
  ledger:['#5ce1bd','#00a181',
    '<rect x="11" y="8" width="27" height="32" rx="5"/><path d="M17 9v30" stroke="currentColor" stroke-width="2" opacity=".56"/><path d="M9 15h4m-4 9h4m-4 9h4" stroke="white" stroke-width="3"/><path d="M22 19h10m-4-4 4 4-4 4m4 6H22m4-4-4 4 4 4" fill="none" stroke="currentColor" stroke-width="2.2"/>'],
  equipment:['#78b8ff','#3056ec',
    '<rect x="7" y="10" width="34" height="24" rx="4.5"/><rect x="10" y="13" width="28" height="16" rx="2" fill="currentColor"/><path d="M21 33h6l1 5h-8z" opacity=".75"/><path d="M16 38h16" stroke="white" stroke-width="3"/><path d="M15 24v-4m5 4v-7m5 7v-3" stroke="white" stroke-width="2" opacity=".84"/>'],
  maintenance:['#9ba7ba','#4b5c77',
    '<path fill-rule="evenodd" d="M31 8a10 10 0 0 0-12.5 12.6L8.9 31a5.8 5.8 0 0 0 8.2 8.2l10.3-9.9A10.8 10.8 0 0 0 40 16.5l-7 6-7-2-2-6.6zM13 32a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6"/>'],
  lost:['#ff9eb3','#ed4062',
    '<circle cx="21" cy="21" r="12" fill="none" stroke="white" stroke-width="4"/><path d="m30 30 9 9" stroke="white" stroke-width="5"/><path d="M17.8 18a3.3 3.3 0 1 1 5.1 2.8c-1.2.8-1.9 1-1.9 2.6m0 3.7v.1" stroke="white" fill="none" stroke-width="2.5"/>'],
  estimate:['#a694ff','#7554ef',
    '<rect x="11" y="7" width="26" height="34" rx="5"/><rect x="15" y="11" width="18" height="8" rx="2" fill="currentColor"/><path d="M17 24h.1m6.9 0h.1m6.9 0h.1M17 30h.1m6.9 0h.1m6.9 0v6M17 36h.1m6.9 0h.1" stroke="currentColor" stroke-width="3.5"/>'],
  budget:['#6ce290','#16a65b',
    '<path d="M8 18v-2q0-3 4-4l19-5q3-1 3 2v10Z" opacity=".62"/><rect x="8" y="15" width="32" height="23" rx="5"/><rect x="26" y="21.5" width="15" height="10" rx="5" fill="currentColor"/><circle cx="31.5" cy="26.5" r="2"/>'],
  faq:['#6edaff','#1e83f8',
    '<path d="M7 11q8-3 15.6 1.5v25Q15 33 7 36Z"/><path d="M41 11q-8-3-15.6 1.5v25Q33 33 41 36Z" opacity=".82"/><path d="M11 17q4-1 8 1m-8 4q4-1 8 1m10-5q4-2 8-1m-8 6q4-2 8-1" stroke="currentColor" fill="none" stroke-width="2"/>'],
  bot:['#6ddfd4','#079aaa',
    '<path d="M24 8c9.9 0 17 6.3 17 14.8S34 38 24 38q-3 0-6-.9L9 40l2.6-6.6A14 14 0 0 1 7 23C7 14 14.3 8 24 8Z"/><path d="M16 23h.1m7.9 0h.1m7.9 0h.1" stroke="currentColor" stroke-width="4.6"/>']
};
function appIcon(id){
  const [top,bottom,art]=icons[id];
  return '<svg class="app-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false" color="'+bottom+'">'+
    '<defs><linearGradient id="tile-'+id+'" x1=".32" y1="0" x2=".68" y2="1"><stop stop-color="'+top+'"/><stop offset="1" stop-color="'+bottom+'"/></linearGradient></defs>'+
    '<path d="M24 .5C34 .5 39 .5 43.25 4.75S47.5 14 47.5 24 47.5 39 43.25 43.25 34 47.5 24 47.5 9 47.5 4.75 43.25.5 34 .5 24 .5 9 4.75 4.75 14 .5 24 .5Z" fill="url(#tile-'+id+')"/>'+
    '<g fill="white" stroke-linecap="round" stroke-linejoin="round">'+art+'</g></svg>';
}
const indicators=[
  'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 4a3.5 3.5 0 1 0 .01 7 3.5 3.5 0 0 0-.01-7M16 5a3 3 0 0 1 0 5.7M18 14q3 1 3 4v2',
  'M12 2.8a9.2 9.2 0 1 0 .01 18.4A9.2 9.2 0 0 0 12 2.8M7.8 12l3 3 5.6-6',
  'm2 9 10-5 10 5-10 5L2 9zm4 2v6q6 5 12 0v-6m4-2v7',
  'M5 4h14a2 2 0 0 1 2 2v10H3V6a2 2 0 0 1 2-2M12 16v4m-5 0h10'
];
