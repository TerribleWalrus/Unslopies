// three.js r128, loaded once and only when something needs it: the cover on wide screens, and the print area.
let loading;
export const three = () => loading ??= new Promise((done, fail) => {
  const s = document.createElement('script');
  Object.assign(s, { src: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', crossOrigin: 'anonymous', onload: () => done(window.THREE), onerror: fail,
    integrity: 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu' });
  document.head.append(s);
  setTimeout(fail, 8000);
});
