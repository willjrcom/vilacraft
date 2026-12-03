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
