export const styles=`
*{box-sizing:border-box}
:root{--ink:#1f302b;--tea:#13664e;--dim:#566860;--rule:#dce3db;--serif:"Songti SC","STSong","Noto Serif CJK SC",serif}
body{margin:0;background:#faf9f5;color:var(--ink);font:15px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
header{border-bottom:1px solid var(--rule)}
.bar,main{max-width:1160px;width:92%;margin:auto}
.bar,.brand,.badge,.check-head,.tools,.widths,.kicker,.checks>div,.goto{display:flex;align-items:center}
.bar{height:68px;justify-content:space-between}
.brand{font-size:19px;font-weight:700;letter-spacing:-.03em;gap:12px}
.emblem{display:inline-block;width:32px;height:32px;background:#155b46;border-radius:10px 10px 10px 2px;position:relative}
.emblem:after,.emblem:before{content:"";position:absolute;background:#ffcb69;top:7px;left:18px;width:6px;height:16px;border-radius:9px 0;transform:rotate(18deg)}
.emblem:after{background:white;left:8px;top:11px;transform:scaleX(-1) rotate(22deg);height:13px}
.badge{gap:8px;font-size:13px;color:var(--tea)}
.badge b{width:7px;height:7px;border-radius:50%;background:#188460}
.badge span,small,summary span{color:var(--dim);font-size:12px}
main{display:grid;grid-template-columns:minmax(0,.94fr) minmax(440px,1.06fr);gap:6%;padding:30px 0 40px}
.side{padding:10px 0 0 3%;min-width:0}
.kicker{gap:10px;font-size:13px;color:var(--tea);letter-spacing:2px;font-weight:600}
.kicker i{width:28px;height:2px;background:#c37239}
.kicker span{font:13px ui-monospace,monospace}
h1,h2,blockquote,p,figure,dl,dd{margin:0}
h1{font:700 clamp(28px,3vw,39px)/1.3 var(--serif);margin:12px 0 17px;letter-spacing:.04em}
.quote{border-radius:3px 16px 16px 3px;border-left:3px solid #bd7335;padding:17px 22px;background:#f3ecdf;margin-bottom:6px}
blockquote{font:500 18px/1.85 var(--serif);color:#3c3528}
strong{background:linear-gradient(transparent 56%,#f7d79e 56%);font-weight:700}
a{color:var(--tea);text-decoration-thickness:1px;text-underline-offset:4px}
a:hover{color:#98450d}
.goto{gap:6px;width:fit-content;font-size:13px;font-weight:600;text-decoration:none;margin-top:8px}
.goto span{font-size:16px}
details{border-bottom:1px solid var(--rule);font-size:14px}
summary{list-style:none;cursor:pointer;padding:12px 0;font-weight:500}
summary::-webkit-details-marker{display:none}
summary:before{content:"＋";margin-right:8px;color:var(--tea)}
details[open] summary:before{content:"－"}
summary span{float:right}
dl{background:#fff;padding:5px 18px 16px;border-radius:10px;margin-bottom:12px}
dt{font-weight:600;margin-top:10px}
dd{color:var(--dim)}
h2{font-size:18px}
.check-head{justify-content:space-between;margin:19px 0 10px}
.check-head>span{font-size:12px;font-weight:600;color:var(--tea)}
.checks>div{gap:12px;line-height:1.55;padding:4px 0;color:#425049;font-size:14px}
.checks i{display:grid;place-items:center;width:17px;height:17px;border-radius:50%;background:#deeee5;font:600 12px system-ui;color:var(--tea);flex-shrink:0}
.checks b{font-weight:600;color:var(--ink);flex-shrink:0}
.checks a{text-decoration:none;border-bottom:1px solid #9eb6a6;font-size:13px}
.manual{font-size:12px;margin:9px 0 0;color:#945627}
.choices{display:flex;gap:6px;flex-wrap:wrap}
input{position:absolute;width:1px;height:1px;opacity:0}
label{cursor:pointer;user-select:none}
.choices label{padding:6px 11px;border-radius:8px;box-shadow:inset 0 0 0 1px #d5ded7;font-size:13px;background:#fff}
label:hover{color:var(--tea)}
.choices input:checked+label{color:#fff;background:var(--tea);box-shadow:none}
input:focus-visible+label,#w360:focus-visible~.tools [for=w360],#w390:focus-visible~.tools [for=w390],#plain:focus-visible~.tools .plain,:focus-visible{outline:2px solid #b76420;outline-offset:3px}
.result{display:none;margin-top:6px;border-radius:10px;background:#e3efe8;color:#164d3d;padding:13px 17px;flex:1 0 100%;font-size:14px}
.result p{font-size:13px;margin-top:2px}
.missing-photo,.lost-quote{background:#f8e7d6;color:#7c4019}
#preview:checked~.preview,#missing-photo:checked~.missing-photo,#lost-quote:checked~.lost-quote,#duplicate:checked~.duplicate,#decline:checked~.decline{display:block}
.ledger{margin-top:12px;font-size:12px;letter-spacing:.02em;color:var(--dim)}
.ledger b{font:600 13px ui-monospace,monospace;margin-left:3px}
.stage{background:radial-gradient(#4873521a 1px,transparent 1px) 0 0/16px 16px,#e5ebe2;border-radius:24px;display:flex;flex-direction:column;align-items:center;gap:15px;padding:19px 12px;align-self:start;position:sticky;top:12px;min-width:0}
.tools{width:min(100%,390px);font-size:13px;justify-content:space-between}
.widths{border-radius:8px;background:#d4ded5;padding:3px}
.widths label{padding:3px 14px;font:500 13px/1.4 ui-monospace,monospace;border-radius:6px}
#w360:checked~.tools [for=w360],#w390:checked~.tools [for=w390]{background:white;box-shadow:0 1px 5px #31503818}
.plain:before{content:"";display:inline-block;width:10px;height:10px;border:1px solid #739383;border-radius:3px;margin-right:6px;vertical-align:0}
#plain:checked~.tools .plain:before{background:var(--tea);box-shadow:inset 0 0 0 2px white}
.frame{width:min(100%,402px);padding:6px;border-radius:31px;background:#2d3b36;box-shadow:0 20px 34px #203c2921,0 4px 9px #22392e1c}
#w360:checked~.frame{width:min(100%,372px)}
article{background:white;border-radius:25px;overflow-y:auto;height:clamp(490px,calc(100vh - 246px),780px);padding:25px 20px 30px;color:#272925;scrollbar-width:none;scroll-padding:65px}
article::-webkit-scrollbar{display:none}
article h2{font-size:23px;letter-spacing:.03em;font-weight:600;line-height:1.5;margin-bottom:5px}
.author{font-size:14px;color:#556d86;margin-bottom:20px}
.author span{font-size:13px;color:#777;margin-left:8px}
img{display:block;width:100%;height:auto;border-radius:7px}
article p{margin:20px 0;font-size:17px;letter-spacing:.035em;line-height:1.9}
figcaption,.caption,.back,.mobile-back{text-align:center;color:#596a61;font-size:12px;margin-top:7px}
.caption{margin:0}
mark{color:inherit;background:#ffe1aa;padding:.12em 0}
.word{border-bottom:2px solid #8db49c}
article p:target,article .word:target,article :target mark{background:#ffe1aa;outline:none}
#plain:checked~.frame mark,#plain:checked~.frame :target{background:none}
#plain:checked~.frame .word{border:none}
.end{text-align:center;color:#b78a57;font-size:9px;margin:32px auto}
.back{display:block}
.mobile-back{display:none}
@media(max-width:970px){main{width:95%;gap:3%}.side{padding-left:0}.choices label{padding:6px 8px}}
@media(max-width:850px){
main{display:flex;flex-direction:column;gap:24px;max-width:550px;width:100%;padding:16px 0 0}
.side{padding:6px 5% 0}
.bar{height:55px;width:90%}.brand{font-size:16px;gap:8px}.emblem{transform:scale(.88)}
.stage{position:static;width:100%;border-radius:0;gap:12px}
.frame,#w360:checked~.frame{width:min(100%,402px)}
article{height:auto;overflow:visible}
.widths,#w360,#w390{display:none}
.mobile-back{display:block}
}
@media(max-width:440px){
.stage{padding:14px 0 20px}.tools{padding:0 16px}
.frame,#w360:checked~.frame{width:100%;padding:0;border-radius:0;box-shadow:none}
article{border-radius:0}blockquote{font-size:17px}.quote{padding:14px 16px}
.checks>div{gap:8px;font-size:13px}.choices{gap:5px}.choices label{font-size:12px;padding:6px 8px}
}
@media(max-width:370px){.badge span{display:none}.manual{font-size:11px}}
@media print{header,.side,.tools,.caption,.back,.mobile-back{display:none}body,.stage,.frame{background:white}main,.stage,.frame,article{display:block;position:static;height:auto;width:100%;max-width:none;box-shadow:none;overflow:visible}}
`;
