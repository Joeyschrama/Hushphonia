// Runs in the page itself: only there does YouTube's player tell which channel
// is playing. Passes the id and name on to content.js.
(() => {
  let last = '';
  function report() {
    const players = [...document.querySelectorAll('.html5-video-player')];
    const playing = players.find((p) => p.querySelector('video')?.paused === false);
    const player = playing || players.find((p) => p.id === 'movie_player');
    let d;
    try { d = player?.getPlayerResponse?.()?.videoDetails; } catch { /* not ready */ }
    const detail = d?.channelId ? JSON.stringify({ id: d.channelId, name: d.author || '' }) : '';
    if (detail && detail !== last) {
      last = detail;
      document.dispatchEvent(new CustomEvent('hushphonia-channel', { detail }));
    }
  }
  document.addEventListener('playing', report, true);
  document.addEventListener('loadeddata', report, true);
  document.addEventListener('yt-navigate-finish', report);
  document.addEventListener('hushphonia-ready', () => { last = ''; report(); });
  setInterval(report, 1000);
})();
