/* The quest key under the Daily games. One press fetches the wall; nothing else loads before that. */
(function () {
  var k = document.getElementById('gr-quest'); if (!k) return;
  var src = document.currentScript && document.currentScript.src, p = null;
  k.addEventListener('click', function () {
    (p || (p = import(new URL('wall.js', src || location.href).href))).then(function (x) { x.open(k); }, function () { p = null; });
  });
})();
