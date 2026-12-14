// Build platform icon sizes from the NKD mark and wordmark.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('node:fs');
process.chdir(require('node:path').resolve(__dirname, '..'));
const res = 'android/app/src/main/res/';
const mark = fs.readFileSync('public/icon.svg','utf8');
const full = mark.replace('width="512" height="512" viewBox="0 -28 512 512"', 'width="633" height="528" viewBox="0 0 633 528"')
    .replace('translate(0 22)', 'translate(0 0)').replace('</svg>', `
  <g fill="#00365c">
    <path d="M169 478L180 418Q184 399 200 409L238 449L246 407H266L255 466Q252 485 235 477L196 436L189 478ZM266 478L279 407H300L295 436L334 407H366L314 442L355 478H322L293 448L288 478ZM372 426L390 407H431C474 407 468 478 413 478H363L371 434H393L388 460H416C441 460 446 426 422 426Z"/>
    <g transform="translate(87 486) skewX(-13)" fill-rule="evenodd">
      <path id="P" d="M0 25V11H23Q30 11 27 6H0L5 0H25C41 0 39 17 25 17H8V25Z"/>
      <path id="O" transform="translate(36)" d="M18 0C-6 -2 -6 27 18 25C42 27 42 -2 18 0ZM18 6C31 5 31 20 18 19C5 20 5 5 18 6Z"/>
      <path d="M71 0H80L85 16L93 0H100L106 16L113 0H122L109 25H101L96 10L88 25H80Z"/>
      <path id="E" transform="translate(122)" d="M0 25V0H32L27 6H8V10H30L25 15H8V19H32L27 25Z"/>
      <use href="#P" x="155"/><path d="M171 14H181L194 25H183Z"/>
      <path id="S" transform="translate(207)" d="M34 0L29 6H10Q6 9 11 10H25C38 10 37 25 24 25H0L5 19H24Q29 16 23 15H10C-3 15 -2 0 10 0Z"/>
      <use href="#O" x="206"/><path d="M280 0H288V19H310L305 25H280ZM311 0H319V13Q319 20 329 19Q338 20 338 13V0H346V14C346 30 311 30 311 14ZM347 6L352 0H384L379 6H369V25H361V6ZM385 0H393V25H385Z"/>
      <use href="#O" x="360"/><path d="M434 25V0H442L462 15V0H470V25H462L442 10V25Z"/>
      <use href="#S" x="265"/>
    </g>
  </g>
</svg>`);
fs.writeFileSync('public/nkd-logo.svg',full);
async function render(svg, path, width, height, size, white, round=false) {
    const canvas = createCanvas(width,height);
    const ctx = canvas.getContext('2d');
    if (white) {
        ctx.fillStyle = '#fff';
        if (round) { ctx.beginPath(); ctx.arc(width/2,height/2,width/2,0,Math.PI*2); ctx.fill(); }
        else ctx.fillRect(0,0,width,height);
    }
    const img = await loadImage(Buffer.from(svg));
    const h = size*img.height/img.width;
    ctx.drawImage(img,(width-size)/2,(height-h)/2,size,h);
    fs.writeFileSync(path,canvas.toBuffer('image/png'));
}
(async () => {
    await render(full,'../backend/assets/nkd_logo.png',633,528,633,true);
    for (const n of [96,180,192,512]) await render(mark,'public/nkd-'+n+'.png',n,n,n*0.8,true);
    for (const [density,k] of Object.entries({mdpi:1,hdpi:1.5,xhdpi:2,xxhdpi:3,xxxhdpi:4})) {
        const base = res+'mipmap-'+density+'/ic_launcher';
        await render(mark,base+'.png',48*k,48*k,42*k,true);
        await render(mark,base+'_round.png',48*k,48*k,37*k,true,true);
        await render(mark,base+'_foreground.png',108*k,108*k,62*k,false);
    }
})();
