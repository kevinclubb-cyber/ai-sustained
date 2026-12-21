/* The quest key under the Daily games. One press fetches the wall; nothing else loads before that.
   The ?v= on this file's address is passed on to wall.js and game.js, so a visitor's browser never pairs a new page with old code. */
(function () {
  var k = document.getElementById('gr-quest'); if (!k) return;
  var src = (document.currentScript && document.currentScript.src) || location.href, p = null;
  k.addEventListener('click', function () {
    var u = new URL('wall.js', src); u.search = new URL(src).search;
    (p || (p = import(u.href))).then(function (x) { x.open(k); }, function () { p = null; });
  });
})();
