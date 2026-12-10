/** @jsxImportSource hono/jsx */
import { raw } from "hono/utils/html";
import { toHtml } from "./jsx.js";

// Matches the Trifold landing pages (time.trifold.app): same palette, type and layout.
const LANDING_CSS = `
@font-face{font-family:Inter;src:url(/fonts/inter-variable.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:"Schibsted Grotesk";src:url(/fonts/schibstedgrotesk-600.woff2) format("woff2");font-weight:600;font-display:swap}
*{box-sizing:border-box}
html,body{margin:0}
.tt-body{--tt-bg:#FBFAF7;--tt-fg:#1F2A2A;--tt-mute:#5B6663;--tt-line:#E6E3DC;--tt-card:#FFFFFF;
--tt-teal:#0F766E;--tt-teal-2:#14B8A6;--tt-teal-soft:#E3F4F1;--tt-on-teal:#FFFFFF;--tt-apricot:#D9771F;--tt-apricot-soft:#FDF0E1;
--tt-indigo:#5B47C7;--tt-indigo-soft:#EEEBFB;--tt-shadow:0 1px 2px rgba(31,42,42,.06),0 8px 24px rgba(31,42,42,.06);
background:var(--tt-bg);color:var(--tt-fg);font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;
-webkit-font-smoothing:antialiased;line-height:1.5}
@media (prefers-color-scheme:dark){.tt-body{--tt-bg:#111817;--tt-fg:#EEF2F0;--tt-mute:#9AA6A2;--tt-line:#26302E;--tt-card:#18211F;
--tt-teal:#2DD4BF;--tt-teal-2:#14B8A6;--tt-teal-soft:#123532;--tt-on-teal:#06201D;--tt-apricot:#FBA94C;--tt-apricot-soft:#3A2A17;
--tt-indigo:#A99BF2;--tt-indigo-soft:#25213F;--tt-shadow:0 1px 2px rgba(0,0,0,.3),0 8px 24px rgba(0,0,0,.25)}}
.tt{max-width:1120px;margin:0 auto;padding:0 1.25rem}
.tt a{color:inherit}
.tt h1,.tt h2,.tt h3{font-family:"Schibsted Grotesk",Inter,sans-serif;font-weight:600;letter-spacing:-.01em;margin:0}
.tt p{margin:0}
.tt-nav{display:flex;align-items:center;justify-content:space-between;padding:1.1rem 0}
.tt-nav nav{display:flex;align-items:center;gap:1.25rem;font-size:.9375rem}
.tt-nav nav a{text-decoration:none;color:var(--tt-mute)}
.tt-nav nav a:hover{color:var(--tt-fg)}
.tt-brand{display:flex;align-items:center;gap:.55rem;text-decoration:none;font-family:"Schibsted Grotesk",Inter,sans-serif;font-size:1.125rem;font-weight:600}
.tt-btn{display:inline-flex;align-items:center;justify-content:center;padding:.8rem 1.25rem;border-radius:999px;background:var(--tt-teal);color:var(--tt-on-teal)!important;text-decoration:none;font-weight:600;border:1px solid var(--tt-teal);transition:transform .15s}
.tt-btn:hover{transform:translateY(-1px)}
.tt-btn-ghost{background:transparent;color:var(--tt-fg)!important;border-color:var(--tt-line)}
.tt-btn-sm{padding:.45rem .95rem;font-size:.875rem}
.tt-hero{display:grid;grid-template-columns:1.1fr .9fr;gap:3rem;align-items:center;padding:3.5rem 0 4.5rem}
.tt-eyebrow{color:var(--tt-teal);font-weight:600;font-size:.875rem;letter-spacing:.06em;text-transform:uppercase;margin-bottom:.9rem!important}
.tt-hero h1{font-size:clamp(2.4rem,5.2vw,4rem);line-height:1.03}
.tt-lede{font-size:1.1875rem;line-height:1.55;color:var(--tt-mute);margin:1.25rem 0 1.75rem!important;max-width:34rem}
.tt-cta{display:flex;gap:.75rem;flex-wrap:wrap}
.tt-fine{font-size:.875rem;color:var(--tt-mute);margin-top:.9rem!important}
.tt-card{background:var(--tt-card);border:1px solid var(--tt-line);border-radius:18px;padding:1.35rem;box-shadow:var(--tt-shadow)}
.tt-card h3{font-size:1.0625rem;margin-bottom:.4rem}
.tt-card p,.tt-steps p,.tt-fold p{color:var(--tt-mute);line-height:1.55;font-size:.9688rem}
.tt-mock{padding:0;overflow:hidden;transform:rotate(-1.2deg)}
.tt-mock-bar{display:flex;align-items:center;gap:.6rem;padding:.8rem 1rem;border-bottom:1px solid var(--tt-line);font-size:.875rem}
.tt-mock-bar b{font-weight:600}
.tt-mock-bar span{margin-left:auto;color:var(--tt-mute);font-size:.8125rem}
.tt-mock-doc{padding:1.25rem 1.35rem 1.1rem}
.tt-mock-doc h3{font-size:1.25rem;margin-bottom:.75rem}
.tt-line{height:.55rem;border-radius:999px;background:var(--tt-line);margin-bottom:.55rem}
.tt-chart{display:flex;align-items:flex-end;gap:.5rem;height:6.5rem;margin:1rem 0 .9rem;padding:.75rem;border-radius:12px;background:var(--tt-teal-soft)}
.tt-chart i{flex:1;border-radius:6px 6px 2px 2px;background:var(--tt-teal-2)}
.tt-chart i.on{background:var(--tt-teal)}
.tt-mock-confirm{display:flex;align-items:center;gap:.5rem;margin:0 1.35rem 1.35rem;padding:.7rem .85rem;border-radius:10px;background:var(--tt-teal-soft);font-size:.875rem}
.tt-dot{width:8px;height:8px;border-radius:50%;background:var(--tt-teal-2);flex:none}
.tt-section{padding:3rem 0}
.tt-section h2{font-size:clamp(1.6rem,3vw,2.1rem);margin-bottom:.5rem}
.tt-sub{color:var(--tt-mute);margin-bottom:1.5rem!important;font-size:1.0625rem}
.tt-steps{list-style:none;padding:0;margin:1.5rem 0 0;display:grid;grid-template-columns:repeat(3,1fr);gap:1.5rem}
.tt-steps h3{font-size:1.125rem;margin:.75rem 0 .35rem}
.tt-num{display:grid;place-items:center;width:2rem;height:2rem;border-radius:50%;background:var(--tt-teal-soft);color:var(--tt-teal);font-weight:700}
.tt code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.85em;background:var(--tt-teal-soft);padding:.1rem .35rem;border-radius:6px;white-space:nowrap}
.tt-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem;margin-top:1.5rem}
.tt-folds{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem}
.tt-fold{border-radius:18px;padding:1.5rem;border:1px solid var(--tt-line);text-decoration:none;display:block}
.tt-fold h3{font-size:1.375rem;margin:.6rem 0 .35rem}
.tt-fold-time{background:var(--tt-teal-soft)}
.tt-fold-time h3{color:var(--tt-teal)}
.tt-fold-people{background:var(--tt-apricot-soft)}
.tt-fold-people h3{color:var(--tt-apricot)}
.tt-fold-agents{background:var(--tt-indigo-soft)}
.tt-fold-agents h3{color:var(--tt-indigo)}
.tt-tag{display:inline-block;font-size:.75rem;font-weight:600;padding:.2rem .55rem;border-radius:999px;background:var(--tt-card);border:1px solid var(--tt-line);color:var(--tt-mute)}
.tt-fold-time .tt-tag{color:var(--tt-teal);border-color:var(--tt-teal)}
.tt-fold-people .tt-tag{color:var(--tt-apricot);border-color:var(--tt-apricot)}
.tt-foot{border-top:1px solid var(--tt-line);margin-top:2rem;padding:2.5rem 0 3rem;font-size:.9375rem}
.tt-foot-brand{display:flex;align-items:center;gap:.5rem;margin-bottom:.5rem;font-weight:600}
.tt-foot p{color:var(--tt-mute);margin-bottom:1rem!important}
.tt-foot nav{display:flex;gap:1.25rem;flex-wrap:wrap;margin-bottom:1.5rem}
.tt-foot nav a,.tt-credit{color:var(--tt-mute)}
.tt-credit{font-size:.8125rem}
@media (max-width:860px){.tt-hero{grid-template-columns:1fr;gap:2.25rem;padding:2rem 0 3rem}
.tt-steps,.tt-grid,.tt-folds{grid-template-columns:1fr}.tt-nav nav a:not(.tt-btn){display:none}.tt-mock{transform:none}}
@media (prefers-reduced-motion:reduce){.tt-btn{transition:none}.tt-btn:hover{transform:none}}
`;

const DESCRIPTION = "Reports, notes and interactive pages from Trifold, shared by link. " +
  "Open the link you were sent: no account, no sign-in, nothing to install.";

// Public-read landing page. It must not list documents: those are reachable only by link.
export function anonymousHome(siteName: string): string {
  const title = `${siteName} · Pages shared by link`;
  return toHtml(
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#0F766E" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={siteName} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={DESCRIPTION} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="preload" href="/fonts/inter-variable.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
        <link rel="preload" href="/fonts/schibstedgrotesk-600.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
        <style>{raw(LANDING_CSS)}</style>
      </head>
      <body class="tt-body">
        <div class="tt">
          <header class="tt-nav">
            <a class="tt-brand" href="/">
              <img src="/favicon.svg" alt="" width="32" height="32" />
              <span>{siteName}</span>
            </a>
            <nav aria-label="Main">
              <a href="#how">How it works</a>
              <a href="#folds">Trifold</a>
              <a class="tt-btn tt-btn-sm" href="https://time.trifold.app/">Trifold Time</a>
            </nav>
          </header>

          <section class="tt-hero">
            <div>
              <p class="tt-eyebrow">Sharing by Trifold</p>
              <h1>Pages worth reading, one link away</h1>
              <p class="tt-lede">
                Reports, notes and interactive pages, published by Trifold and shared by link. Open the link
                you were sent on any device. No account, no sign-in, nothing to install.
              </p>
              <div class="tt-cta">
                <a class="tt-btn" href="#how">How it works</a>
                <a class="tt-btn tt-btn-ghost" href="https://time.trifold.app/">Book a time with us</a>
              </div>
              <p class="tt-fine">Pages are never listed here. Only people with the link can find one.</p>
            </div>
            <div aria-hidden="true">
              <div class="tt-card tt-mock">
                <div class="tt-mock-bar">
                  <img src="/favicon.svg" alt="" width="20" height="20" />
                  <b>Quarterly review</b>
                  <span>shared by link</span>
                </div>
                <div class="tt-mock-doc">
                  <h3>Where the time went</h3>
                  <div class="tt-line" style="width:92%"></div>
                  <div class="tt-line" style="width:78%"></div>
                  <div class="tt-chart">
                    <i style="height:38%"></i>
                    <i style="height:55%"></i>
                    <i style="height:47%"></i>
                    <i class="on" style="height:88%"></i>
                    <i style="height:64%"></i>
                    <i style="height:72%"></i>
                  </div>
                  <div class="tt-line" style="width:85%"></div>
                  <div class="tt-line" style="width:60%"></div>
                </div>
                <div class="tt-mock-confirm"><span class="tt-dot"></span>Opens in any browser · no sign-in</div>
              </div>
            </div>
          </section>

          <main>
            <section id="how" class="tt-section">
              <h2>How it works</h2>
              <ol class="tt-steps">
                <li>
                  <span class="tt-num">1</span>
                  <h3>We publish a page</h3>
                  <p>A report, a plan or an interactive page goes up from our own tools, in one step.</p>
                </li>
                <li>
                  <span class="tt-num">2</span>
                  <h3>You get a link</h3>
                  <p>Every page has its own address, like <code>share.trifold.app/d/…</code>, sent only to the people it is for.</p>
                </li>
                <li>
                  <span class="tt-num">3</span>
                  <h3>Open and read</h3>
                  <p>It opens in your browser, on a phone or a laptop. Updates land on the same link.</p>
                </li>
              </ol>
            </section>

            <section class="tt-section">
              <h2>Made to be opened, not installed</h2>
              <div class="tt-grid">
                <div class="tt-card"><h3>No sign-in</h3><p>No account, no password, no email to confirm. The link is all you need.</p></div>
                <div class="tt-card"><h3>Safe to open</h3><p>Each page runs in a sandbox, cut off from your browser data and from the rest of this site.</p></div>
                <div class="tt-card"><h3>Not listed anywhere</h3><p>There is no index of pages. A page is found only through its link.</p></div>
                <div class="tt-card"><h3>Always current</h3><p>When a page is updated, the link you have shows the new version.</p></div>
                <div class="tt-card"><h3>Any screen</h3><p>Pages adapt to phones, tablets and desktops, in light or dark mode.</p></div>
                <div class="tt-card"><h3>More than text</h3><p>Charts, slides, interactive tools, Markdown and code, each shown as it was made.</p></div>
              </div>
            </section>

            <section id="folds" class="tt-section">
              <h2>Part of Trifold</h2>
              <p class="tt-sub">Trifold brings together the time, people and help that hold a busy life together.</p>
              <div class="tt-folds">
                <a class="tt-fold tt-fold-time" href="https://time.trifold.app/">
                  <span class="tt-tag">Here now</span>
                  <h3>Time</h3>
                  <p>Booking pages and calendars, at time.trifold.app.</p>
                </a>
                <div class="tt-fold tt-fold-people">
                  <span class="tt-tag">Rolling out</span>
                  <h3>People</h3>
                  <p>The people you meet, remembered: who, when and what you said you'd do.</p>
                </div>
                <div class="tt-fold tt-fold-agents">
                  <span class="tt-tag">Have to ask</span>
                  <h3>Agents</h3>
                  <p>Helpers that draft, brief and follow up. Nothing is sent without your yes.</p>
                </div>
              </div>
            </section>
          </main>

          <footer class="tt-foot">
            <div class="tt-foot-brand">
              <img src="/favicon.svg" alt="" width="24" height="24" />
              <span>{siteName}</span>
            </div>
            <p>Pages shared by link, from Trifold.</p>
            <nav aria-label="Footer">
              <a href="https://time.trifold.app/">Trifold Time</a>
              <a href="https://time.trifold.app/privacy">Privacy</a>
              <a href="https://time.trifold.app/terms">Terms</a>
            </nav>
            <p class="tt-credit">
              Built on <a href="https://github.com/jonesphillip/sharehtml">sharehtml</a>, open source under the{" "}
              <a href="https://github.com/jonesphillip/sharehtml/blob/main/LICENSE">Apache 2.0 license</a>.
            </p>
          </footer>
        </div>
      </body>
    </html>,
  );
}
