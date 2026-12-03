const shapes={
 furniture:'<path d="M4 11V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4M4 18v2m16-2v2M3 11a2 2 0 0 1 4 0v3h10v-3a2 2 0 0 1 4 0v6H3z"/>',
 walls:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18M3 15h18M9 4v5m6 0v6m-6 0v5"/>',
 roofs:'<path d="M2 14 12 4l10 10M5 14h14v5H5zM12 4v10"/>',
 fences:'<path d="M4 21V6l2-2 2 2v15M10 21V6l2-2 2 2v15M16 21V6l2-2 2 2v15M2 11h20M2 17h20"/>',
 doors:'<path d="M5 21V3h14v18M8 21V5l9-2v18M13 13h.5"/>',
 windows:'<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M12 3v18M3 12h18"/>',
 gates:'<path d="M3 21V3m18 18V3M3 6h18M3 19h18M7 6v13m5-13v13m5-13v13"/>',
 entrygates:'<path d="M3 21V9l9-6 9 6v12M6 21V11h12v10M6 14h12M6 17h12"/>',
 floors:'<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5M8 5l9 5"/>',
 pools:'<path d="M2 16q2-3 5 0t5 0 5 0 5 0M2 21q2-3 5 0t5 0 5 0 5 0M7 13V5a2 2 0 0 1 4 0m3 8V5a2 2 0 0 1 4 0M7 9h7"/>',
 leisure:'<path d="M3 12a9 9 0 0 1 18 0H3zM12 3v18m-5 0h10M7 12q0-6 5-9m5 9q0-6-5-9"/>',
 pranks:'<path d="m3 21 3-13 10 10zM15 3l-2 5m6-3 2-2m-2 10 3-2M7 3l1 2m9 2-2 4"/>',
 animals:'<path d="M7 14c2-4 8-4 10 0s-1 7-5 5-7-1-5-5z"/><ellipse cx="4" cy="10" rx="2" ry="3"/><ellipse cx="9" cy="5" rx="2" ry="3"/><ellipse cx="15" cy="5" rx="2" ry="3"/><ellipse cx="20" cy="10" rx="2" ry="3"/>',
 signs:'<rect x="3" y="4" width="18" height="11" rx="2"/><path d="M7 8h10M8 11h8m-4 4v7"/>',
 profile:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 friends:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6m6 11v-3a6 6 0 0 0-4-6"/>',
 undo:'<path d="m8 5-5 5 5 5M3 10h11a6 6 0 0 1 0 12"/>',
 redo:'<path d="m16 5 5 5-5 5m5-5H10a6 6 0 0 0 0 12"/>',
 arrow:'<path d="m9 6 6 6-6 6"/>'
};
export function uiIcon(name){const wrap=document.createElement('span');wrap.className='ui-icon';wrap.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[name]||shapes.furniture)+'</svg>';return wrap}
Object.assign(shapes,{
 chair:'<path d="M7 13V4h10v9M5 13h14v4H5zM6 17v4m12-4v4"/>',
 table:'<path d="M3 8h18v4H3zM5 12v9m14-9v9M5 17h14"/>',
 tv:'<rect x="3" y="3" width="18" height="12" rx="2"/><path d="M12 15v3m-5 0h10M3 21h18"/>',
 bed:'<path d="M3 21V5m18 16v-7M3 17h18M3 10h5a3 3 0 0 1 3 3v1m0-4h8a2 2 0 0 1 2 2v2H3"/>',
 wardrobe:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18m-3-10v3m6-3v3"/>',
 night:'<rect x="5" y="5" width="14" height="14" rx="1"/><path d="M5 12h14M10 8h4m-4 8h4M7 19v2m10-2v2"/>',
 fridge:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M6 9h12M9 5v2m0 5v4"/>',
 stove:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M7 6h2m6 0h2M7 13h10v5H7z"/>',
 counter:'<path d="M3 6h18v3H3zM5 9v12h14V9M12 9v12M7 12h3m4 0h3"/>',
 sink:'<path d="M3 10h18c0 5-4 7-9 7s-9-2-9-7zM12 10V5a3 3 0 0 1 6 0m-9 12v4m6-4v4"/>',
 toilet:'<path d="M3 4h7v8H3zM5 12h16c0 4-3 6-8 6h-2l-2 3H5l1-4"/>',
 shower:'<path d="M5 21V7a4 4 0 0 1 8 0v1m-4 3h8m-7 3v2m3-2v2m3-2v2m-7 3v1m4-1v1m4-1v1"/>',
 lounger:'<path d="m3 7 6 9h12M5 17h14M7 17l-2 4m12-4 2 4"/>',
 planter:'<path d="M7 14h10l-2 7H9zM12 14V5m0 6C5 11 4 6 4 5c6 0 8 3 8 6zm0-2c0-4 4-6 8-6 0 4-3 6-8 6z"/>',
 stairs:'<path d="M3 21v-5h6v-5h6V6h6v15z"/>',
 tree:'<path d="M12 21v-6m-6 6h12M7 15a5 5 0 0 1-3-9 5 5 0 0 1 8-3 5 5 0 0 1 8 4 5 5 0 0 1-3 8z"/>',
 pencil:'<path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4"/>',
 trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
 rotate:'<path d="M20 11a8 8 0 1 1-2.3-5.7L21 8M21 3v5h-5"/>'
});
export function catalogIcon(type,category){const aliases={single:'bed',outdoorsofa:'furniture',poolside:'lounger',poolladder:'stairs',buildstairs:'stairs',planterbox:'planter',bench:'chair',picnic:'table'};return uiIcon(aliases[type]||(Object.hasOwn(shapes,type)?type:category))}
