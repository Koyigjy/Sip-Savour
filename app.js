/*
 * Sip & Savour: a 7-day food and beverage savouring study (EP0711 CA3, Group 2)
 *
 * How it works:
 *  - Day 0 and the final check-in ask the 12 SPANE feelings (one per screen, then a review screen).
 *  - Days 1 to 7 each have a sealed scratch-card ticket with a theme and a savouring technique,
 *    a "before" mood rating, then a check-in (mood after, what they had, why, and two reflections).
 *  - Answers are sent to a Google Apps Script (Code.gs), which saves them to the group's Google Sheet.
 *  - Progress is also kept in the browser (localStorage) so the page remembers where each person is.
 *  - "My page" and the Makan Wrapped recap are built only from the participant's own data on their device.
 */
{
  /* ===== SETTINGS: change these ===== */
  const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwlDV4KszCvGdqXn5Hj-7VTT0nfxr0T_Lwo9_CREftqMs74OUR-cw2ntTossUe3dXa4/exec"; // Apps Script web app URL. Empty = demo mode: nothing is sent, all days open
  const DAY0 = "2027-01-12"; // date of the Day 0 survey (YYYY-MM-DD)
  const CODE_RE = /^Y\d{2,3}$/; // participant code format, e.g. Y01
  const LOCK_DAYS = false; // false = every day open (for testing). Set to true before the study so tickets open on their dates
  /* ================================== */
  /* ---------- Study content ---------- */
  // SPANE items (Diener et al., 2010). POS/NEG are the positions of the positive and negative feelings.
  const DEMO = !SCRIPT_URL;
  const SP = [
    "Positive",
    "Negative",
    "Good",
    "Bad",
    "Pleasant",
    "Unpleasant",
    "Happy",
    "Sad",
    "Afraid",
    "Joyful",
    "Angry",
    "Contented",
  ];
  const POS = [0, 2, 4, 6, 9, 11],
    NEG = [1, 3, 5, 7, 8, 10];
  const LAB = ["Very rarely or never", "Rarely", "Sometimes", "Often", "Very often or always"];
  // The 7 daily themes: title, examples, technique, form of savouring, ticket colour, reflection hint.
  const DAYS = [
    {
      t: "A lunch favourite",
      ex: "chicken rice, mee pok, nasi lemak",
      how: "Slow down: put your phone away, then notice the texture, smell and taste.",
      form: "In the moment",
      ask: "What did you notice when you slowed down?",
      c: "#ff9fbb",
      hint: "e.g. the texture, the smell, how the first bite tasted",
    },
    {
      t: "A sweet treat you like",
      ex: "cakes, sweets, kueh",
      how: "Sharpen the senses: close your eyes for the first bite.",
      form: "In the moment",
      ask: "What stood out with your eyes closed?",
      c: "#ffd36b",
      hint: "e.g. what stood out with your eyes closed",
    },
    {
      t: "A childhood snack",
      ex: "White Rabbit, Mamee, haw flakes",
      how: "Look back: what memory does it bring up? Stay with it for a while.",
      form: "Looking back",
      ask: "What memory came back?",
      c: "#9fdcb0",
      hint: "e.g. the memory it brought back: where, who, what you felt then",
    },
    {
      t: "Something to share",
      ex: "fries, a box of kueh, a pizza",
      how: "Eat it with someone and talk about it as you go. No one around? Share it over a video call or by text instead.",
      form: "In the moment",
      ask: "Who did you share it with, and how was it?",
      c: "#c4adf2",
      hint: "e.g. who you shared it with and what you talked about",
    },
    {
      t: "A drink you love",
      ex: "teh, Milo, bubble tea",
      how: "Take a mental photo: describe the moment in exactly 6 words.",
      form: "In the moment",
      ask: "Your 6 words, then a line on how it felt.",
      c: "#ffb38a",
      hint: "Start with your 6 words, then anything else you noticed",
    },
    {
      t: "A healthy meal you enjoy",
      ex: "yong tau foo, fish soup, a rice bowl",
      how: "Appreciate the story behind it: before you eat, think about who cooked it or where it came from, then savour every bite knowing that.",
      form: "In the moment",
      ask: "",
      c: "#9fd3f5",
      hint: "e.g. who made it or where it came from, and how that changed the way it tasted",
    },
    {
      t: "A favourite you can easily get",
      ex: "any comfort food or drink",
      how: "Look forward: before you eat, spend a minute imagining the first bite (the smell, the taste), then savour it and notice whether it lives up to the hype.",
      form: "Looking forward",
      ask: "",
      c: "#f27ba0",
      hint: "e.g. what you imagined before eating, and whether it lived up to the hype",
    },
  ];
  const FACES = ["😣", "😞", "🙁", "😕", "😐", "🙂", "😊", "😄", "😁", "🤩"];
  const $ = (id) => document.getElementById(id);
  /* ---------- Helpers and saved progress ---------- */
  const view = $("view");
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const fresh = (code) => ({
    code,
    consent: false,
    done: {},
    rev: {},
    pre: null,
    post: null,
    log: {},
    extra: {},
  });
  let st;
  try {
    st = JSON.parse(localStorage.getItem("stl2")) || fresh("");
  } catch (e) {
    st = fresh("");
  }
  const save = () => {
    try {
      localStorage.setItem("stl2", JSON.stringify(st));
    } catch (e) {
      try {
        for (const k in st.log) delete st.log[k].thumb;
        localStorage.setItem("stl2", JSON.stringify(st));
      } catch (e2) {}
    }
  };
  const day0 = () => {
    const [y, m, d] = DAY0.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  // Which study day it is today (0 = Day 0). Used to lock tickets until their date when LOCK_DAYS is on.
  const todayIdx = () => {
    const n = new Date(),
      t = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return Math.round((t - day0()) / 864e5);
  };
  const dIdx = (i) => (i === 8 ? 7 : i);
  const unlocked = (i) => DEMO || !LOCK_DAYS || dIdx(i) <= todayIdx();
  const opensOn = (i) => {
    const d = day0();
    d.setDate(d.getDate() + dIdx(i));
    return d.toLocaleDateString("en-SG", { day: "numeric", month: "short" });
  };
  const sum = (a, ix) => ix.reduce((s, i) => s + a[i], 0);
  let cur = 0;
  // Sends one submission to the Apps Script. In demo mode nothing is sent.
  async function send(p) {
    if (DEMO) {
      await new Promise((r) => setTimeout(r, 350));
      return { ok: true };
    }
    const r = await fetch(SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(p),
    });
    return r.json();
  }
  /* ---------- Ticket strip and header ---------- */
  function strip() {
    $("strip").innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8]
      .map((i) => {
        const lk = !unlocked(i),
          dn = st.done[i],
          c = i > 0 && i < 8 ? DAYS[i - 1].c : "#ffffff";
        const num = i === 8 ? "★" : String(i);
        const sub = dn
          ? "Done"
          : lk
            ? opensOn(i)
            : i === 0
              ? "Start"
              : i === 8
                ? "Final"
                : st.rev[i]
                  ? DAYS[i - 1].t.split(" ").slice(-1)[0]
                  : "Sealed";
        const lab = i === 8 ? "Final check-in" : "Day " + i;
        return `<button class="tk${dn ? " done" : ""}${lk ? " lock" : ""}${cur === i ? " now" : ""}" style="--c:${c}" data-i="${i}" ${lk ? 'aria-disabled="true"' : ""} aria-label="${lab}${dn ? ", done" : lk ? ", opens " + opensOn(i) : ""}"><b>${num}</b><span>${esc(sub)}</span></button>`;
      })
      .join("");
  }
  function header() {
    $("who").textContent = st.code
      ? `Participant ${st.code}`
      : "Enter your participant code to start.";
    $("switch").hidden = !st.code;
    $("mepg").hidden = !(st.code && st.consent);
    $("sample").hidden = !DEMO;
    $("mode").textContent = DEMO
      ? "Demo mode: answers stay on this device and nothing is sent. All days are open."
      : (LOCK_DAYS ? "" : "Testing mode: all days are open. ") +
        "Your answers are saved under your participant code, never your name.";
  }
  function msg(t, err) {
    const m = $("msg");
    if (m) {
      m.textContent = t;
      m.className = "msg" + (err ? " err" : "");
    }
  }
  /* ---------- Welcome and consent screen ---------- */
  function startView() {
    view.innerHTML = `<h2>Welcome</h2>
 <p>Each day for 7 days, you'll open a sealed ticket with a food theme and a way to savour it. Pick anything that fits, savour it for 5 to 7 minutes, then do a 2 to 3 minute check-in. On Day 0 and after Day 7 you'll answer 12 one-word questions, and at the end you get your own <b>Makan Wrapped</b>.</p>
 <div class="chk"><input type="checkbox" id="ok" ${st.consent ? "checked" : ""}><label for="ok" style="margin:0;font-weight:400">I have read and signed the consent form, and I know I can skip a day or withdraw at any time.</label></div>
 <label for="cd">Your participant code</label><input type="text" id="cd" value="${esc(st.code)}" placeholder="e.g. Y07" autocomplete="off" autocapitalize="characters">
 <div class="row"><button id="go">Let's makan</button><span id="msg" class="msg"></span></div>`;
    $("go").onclick = () => {
      const c = $("cd").value.trim().toUpperCase();
      if (!$("ok").checked) return msg("Please tick the consent box first.", 1);
      if (!CODE_RE.test(c)) return msg("Check your code: it looks like Y07.", 1);
      if (c !== st.code) st = fresh(c);
      st.consent = true;
      save();
      header();
      open(DEMO || !LOCK_DAYS ? firstOpen() : Math.max(0, Math.min(8, todayIdx())));
    };
  }
  const firstOpen = () => {
    for (let i = 0; i <= 8; i++) if (!st.done[i]) return i;
    return 8;
  };
  /* ---------- SPANE check-in (Day 0 and final), one feeling per screen ---------- */
  function survey(i) {
    const ans = {};
    let k = 0,
      reviewing = false;
    const name = i ? "Final check-in" : "Day 0 check-in";
    const intro = () => {
      view.innerHTML = `<h2>${name}</h2><p>${i ? "Same 12 feelings as Day 0, so we can compare your week. " : "Before your first ticket. "}You'll see 12 feelings, one at a time. For each one, tap how often you felt it in the <b>past 7 days</b>.</p><p><b>Go with your gut.</b> Your first instinct is the best answer, so don't overthink it. Most weeks are a mix of good and bad, and there are no right answers.</p><p class="muted">About 1 to 2 minutes. You can check and change your answers at the end.</p><div class="row"><button id="st">Start</button></div>`;
      $("st").onclick = () => {
        k = 0;
        ask();
      };
    };
    const next = () => {
      if (reviewing) return review();
      k++;
      k < 12 ? ask() : review();
    };
    const ask = () => {
      const w = SP[k];
      view.innerHTML = `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="12" aria-valuenow="${k}"><i style="width:${(k / 12) * 100}%"></i></div>
  <p class="muted qn">Feeling ${k + 1} of 12 · past 7 days</p><p class="qq">How often did you feel</p><p class="qw">${w.toLowerCase()}?</p>
  <div class="olist" role="group" aria-label="How often did you feel ${w.toLowerCase()}">${LAB.map((l, v) => `<button type="button" data-v="${v + 1}" aria-pressed="${ans[k] === v + 1}"><b>${v + 1}</b><span>${l}</span></button>`).join("")}</div>
  <div class="row" style="justify-content:space-between"><button class="ghost" id="bk">${reviewing ? "Back to review" : k ? "Back" : "Instructions"}</button>${ans[k] && !reviewing ? `<button id="fw">Next</button>` : ""}</div>`;
      view.querySelectorAll(".olist button").forEach(
        (b) =>
          (b.onclick = () => {
            ans[k] = +b.dataset.v;
            view
              .querySelectorAll(".olist button")
              .forEach((x) => x.setAttribute("aria-pressed", x === b));
            setTimeout(next, 220);
          }),
      );
      $("bk").onclick = () => {
        if (reviewing) review();
        else if (k) {
          k--;
          ask();
        } else intro();
      };
      if ($("fw")) $("fw").onclick = next;
    };
    const review = () => {
      reviewing = true;
      view.innerHTML = `<div class="prog"><i style="width:100%"></i></div><h2>Check your answers</h2><p class="muted">Tap any feeling to change it.</p>
  <div class="rev">${SP.map((w, q) => `<button type="button" data-q="${q}"><span>${w}</span><b>${ans[q]}</b><em>${LAB[ans[q] - 1]}</em></button>`).join("")}</div>
  ${
    i
      ? `<label for="x1">Optional: what, if anything, changed for you this week?</label><textarea id="x1" maxlength="400">${esc(st.draft1 || "")}</textarea>
  <label for="x2">Optional: which day did you enjoy most, and why?</label><textarea id="x2" maxlength="400">${esc(st.draft2 || "")}</textarea>`
      : ""
  }
  <div class="row"><button id="sub">${i ? "Submit and open my Wrapped" : "Submit"}</button><span id="msg" class="msg"></span></div>`;
      view.querySelectorAll(".rev button").forEach(
        (b) =>
          (b.onclick = () => {
            if (i) {
              st.draft1 = $("x1").value;
              st.draft2 = $("x2").value;
            }
            k = +b.dataset.q;
            ask();
          }),
      );
      $("sub").onclick = async () => {
        const items = SP.map((_, q) => ans[q]);
        const extra = i ? { changed: $("x1").value.trim(), favourite: $("x2").value.trim() } : {};
        $("sub").disabled = true;
        msg("Saving…");
        try {
          const r = await send({ type: "survey", code: st.code, day: i, items, ...extra });
          if (!r.ok) throw new Error(r.error || "Not saved");
          st[i ? "post" : "pre"] = items;
          st.done[i] = true;
          if (i) st.extra = extra;
          delete st.draft1;
          delete st.draft2;
          save();
          if (i) wrapped();
          else {
            saved("Day 0 done. Your first sealed ticket is waiting!");
            view.insertAdjacentHTML(
              "beforeend",
              `<div class="go"><b>📲 Optional: add a shortcut to your home screen</b><br>It’s just a bookmark to this page with a cute icon. Nothing is downloaded or installed, and you can delete it anytime.<br>iPhone: tap Share, then <b>Add to Home Screen</b>.<br>Android: tap ⋮, then <b>Add to Home screen</b>.</div>`,
            );
          }
        } catch (e) {
          msg("Couldn't save: " + e.message + ". Check your connection and try again.", 1);
          $("sub").disabled = false;
        }
      };
    };
    intro();
  }
  /* ---------- Sealed ticket: scratch card reveal ---------- */
  function sealed(i) {
    const d = DAYS[i - 1];
    view.innerHTML = `<div class="ticket" style="--c:${d.c}">
  <div class="reveal"><span>Day ${i} · today's theme</span><span class="th">${esc(d.t)}</span><span><span class="tag">${d.form}</span></span></div>
  ${st.rev[i] ? "" : `<canvas id="scr" aria-hidden="true"></canvas>`}</div>
  ${st.rev[i] ? "" : `<p class="muted" style="text-align:center;margin:8px 0 0" id="sh">Scratch the ticket with your finger ✨ <button class="ghost" id="rv" style="min-height:36px;font-size:14px;margin-left:6px">Just reveal it</button></p>`}
  <div id="after"></div>`;
    if (st.rev[i]) return daily(i);
    const cv = $("scr"),
      box = cv.parentElement,
      ctx = cv.getContext("2d");
    let done = false,
      moves = 0,
      last = null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const paint = () => {
      const W = box.clientWidth,
        H = box.clientHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = d.c;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,.55)";
      for (let y = 11; y < H; y += 22)
        for (let x = 11; x < W; x += 22) {
          ctx.beginPath();
          ctx.arc(x, y, 3.5, 0, 7);
          ctx.fill();
        }
      ctx.fillStyle = "#3b2340";
      ctx.textAlign = "center";
      ctx.font = "700 18px Nunito,sans-serif";
      ctx.fillText("Sip & Savour ♡ ticket", W / 2, 40);
      const big = String(i).padStart(2, "0");
      ctx.font = `700 ${Math.round(W * 0.42)}px Fredoka,sans-serif`;
      ctx.fillStyle = "#3b2340";
      ctx.fillText(big, W / 2 + 5, H * 0.62 + 5);
      ctx.fillStyle = "#fff";
      ctx.fillText(big, W / 2, H * 0.62);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(22, H - 66, W - 44, 42, 21);
      else ctx.rect(22, H - 66, W - 44, 42);
      ctx.fill();
      ctx.fillStyle = "#3b2340";
      ctx.font = "800 17px Nunito,sans-serif";
      ctx.fillText("Scratch me!", W / 2, H - 39);
    };
    paint();
    const finish = () => {
      if (done) return;
      done = true;
      st.rev[i] = true;
      save();
      cv.classList.add("gone");
      $("sh")?.remove();
      strip();
      setTimeout(() => {
        cv.remove();
        daily(i);
      }, 450);
    };
    const cleared = () => {
      const im = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let c = 0,
        n = 0;
      for (let p = 3; p < im.length; p += 64) {
        n++;
        if (im[p] < 40) c++;
      }
      return n ? c / n : 0;
    };
    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const scratch = (e) => {
      if (done) return;
      const [x, y] = pos(e);
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 46;
      ctx.beginPath();
      const [lx, ly] = last || [x, y];
      ctx.moveTo(lx, ly);
      ctx.lineTo(x + 0.1, y);
      ctx.stroke();
      last = [x, y];
      if (++moves % 8 === 0 && cleared() > 0.45) finish();
    };
    cv.onpointerdown = (e) => {
      cv.setPointerCapture?.(e.pointerId);
      last = null;
      scratch(e);
    };
    cv.onpointermove = (e) => {
      if (e.buttons || e.pointerType === "touch") scratch(e);
    };
    cv.onpointerup = () => {
      last = null;
      if (!done && cleared() > 0.45) finish();
    };
    $("rv").onclick = finish;
  }
  /* ---------- Daily savouring and check-in ---------- */
  // Shrinks a photo before upload so it stays small.
  function shrink(file, max) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        res(c.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }
  const moodRow = (id, v) =>
    `<div class="mood"><span class="face2" id="${id}f" aria-hidden="true">${FACES[v - 1]}</span><div class="mcol"><input type="range" id="${id}" min="1" max="10" value="${v}"><div class="mscale" aria-hidden="true"><span>1 very bad</span><span>5 okay</span><span>10 very good</span></div></div></div>`;
  const bindMood = (id) => {
    $(id).oninput = (e) => {
      $(id + "v").textContent = e.target.value;
      $(id + "f").textContent = FACES[e.target.value - 1];
    };
  };
  function taskCard(d) {
    return `<div class="task" style="--c:${d.c}"><b>Today: ${esc(d.t)}</b><br>Pick one you enjoy <span class="muted">(e.g. ${esc(d.ex)})</span><br><br><b>How to savour it</b><br>${esc(d.how)}<br><span class="muted">Savour for about 5 to 7 minutes, then come back for a 2 to 3 minute check-in.</span></div>`;
  }
  function daily(i) {
    const d = DAYS[i - 1];
    st.before = st.before || {};
    if (st.before[i] == null) {
      $("after").innerHTML = `${taskCard(d)}
  <label for="mb">Before you start: how do you feel right now? <b id="mbv">5</b>/10</label>${moodRow("mb", 5)}
  <div class="row"><button id="go2">Got it, start savouring</button></div>`;
      bindMood("mb");
      $("go2").onclick = () => {
        st.before[i] = +$("mb").value;
        save();
        daily(i);
      };
      return;
    }
    let did = "",
      photo = "",
      thumb = "";
    $("after").innerHTML =
      `<details class="task" style="--c:${d.c}"><summary><b>Today: ${esc(d.t)}</b></summary><p style="margin:8px 0 0">${esc(d.how)}</p></details>
 <div class="go"><b>Enjoy! 📵 Put your phone away and savour it.</b><br>Come back here when you're done. Your "before" mood (${st.before[i]}/10) is saved.</div>
 <h2 style="margin-top:20px;font-size:22px">Check-in</h2>
 <span class="lbl">Did you do it?</span>
 <div class="seg" role="group" aria-label="Did you do it">${["Fully", "Partly", "Skipped"].map((v) => `<button type="button" data-d="${v}" aria-pressed="false">${v}</button>`).join("")}</div>
 <label for="fd">What did you have?</label><input type="text" id="fd" maxlength="80" placeholder="e.g. chicken rice from the canteen">
 <label for="wy">Why did you choose it?</label><input type="text" id="wy" maxlength="200" placeholder="e.g. it's my comfort food after a long day">
 <label for="ma">And now: how do you feel right now? <b id="mav">${st.before[i]}</b>/10</label>${moodRow("ma", st.before[i])}
 <label for="nt">What did you notice?</label><textarea id="nt" maxlength="500" placeholder="${esc(d.hint)}"></textarea>
 <label for="fl">How did it make you feel?</label><textarea id="fl" maxlength="500" placeholder="A sentence or two is great. Write more if you want!"></textarea>
 <label for="ph">Photo of your food (optional, no faces please)</label><input type="file" id="ph" accept="image/*"><img id="pv" class="thumb" alt="Your photo" hidden>
 <div class="row"><button id="sub">Submit Day ${i}</button><span id="msg" class="msg"></span></div>`;
    st.drafts = st.drafts || {};
    const dr = st.drafts[i] || {};
    const keep = () => {
      st.drafts[i] = {
        did,
        fd: $("fd").value,
        wy: $("wy").value,
        ma: $("ma").value,
        nt: $("nt").value,
        fl: $("fl").value,
      };
      save();
    };
    if (dr.fd != null) {
      $("fd").value = dr.fd;
      $("wy").value = dr.wy;
      $("nt").value = dr.nt;
      $("fl").value = dr.fl;
      if (dr.ma) {
        $("ma").value = dr.ma;
        $("mav").textContent = dr.ma;
        $("maf").textContent = FACES[dr.ma - 1];
      }
    }
    view.querySelectorAll("[data-d]").forEach((b) => {
      if (dr.did === b.dataset.d) {
        did = dr.did;
        b.setAttribute("aria-pressed", "true");
      }
      b.onclick = () => {
        did = b.dataset.d;
        view.querySelectorAll("[data-d]").forEach((x) => x.setAttribute("aria-pressed", x === b));
        keep();
      };
    });
    bindMood("ma");
    ["fd", "wy", "ma", "nt", "fl"].forEach((id) => $(id).addEventListener("input", keep));
    $("ph").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        photo = await shrink(f, 800);
        thumb = await shrink(f, 240);
        $("pv").src = photo;
        $("pv").hidden = false;
      } catch (er) {
        msg("That photo couldn't be read. Try another.", 1);
      }
    };
    $("sub").onclick = async () => {
      const food = $("fd").value.trim(),
        why = $("wy").value.trim(),
        notice = $("nt").value.trim(),
        feel = $("fl").value.trim(),
        moodAfter = +$("ma").value,
        moodBefore = st.before[i];
      if (!did) return msg("Tap Fully, Partly or Skipped first.", 1);
      if (did !== "Skipped" && (!food || !why || !notice || !feel))
        return msg("Fill in what you had, why, what you noticed and how it felt.", 1);
      $("sub").disabled = true;
      msg(photo ? "Uploading…" : "Saving…");
      try {
        const r = await send({
          type: "daily",
          code: st.code,
          day: i,
          did,
          food,
          why,
          moodBefore,
          moodAfter,
          notice,
          feel,
          photo,
        });
        if (!r.ok) throw new Error(r.error || "Not saved");
        st.log[i] = { did, food, why, mood: moodAfter, before: moodBefore, txt: notice, thumb };
        st.done[i] = true;
        if (st.drafts) delete st.drafts[i];
        save();
        i < 7 ? saved(`Day ${i} logged. Tomorrow's ticket is still sealed…`) : finalPrompt();
      } catch (e) {
        msg("Couldn't save: " + e.message + ". Try again.", 1);
        $("sub").disabled = false;
      }
    };
  }
  /* ---------- After Day 7 ---------- */
  function finalPrompt() {
    strip();
    view.innerHTML = `<h2>All 7 tickets done! 🎉</h2><p>One last thing: your final check-in. It's the same 12 feelings as Day 0 (1 to 2 minutes), and then you get your <b>Makan Wrapped</b>.</p><div class="row"><button id="fin">Do my final check-in</button></div>`;
    $("fin").onclick = () => open(8);
  }
  function saved(t) {
    strip();
    view.innerHTML = `<h2>Saved ✓</h2><p>${esc(t)}</p><p class="muted">Use the same link tomorrow. Your code is remembered on this device.</p>`;
  }
  /* ---------- Mood chart (used on My page and in the Makan Wrapped) ---------- */
  function moodChart(s, L, best) {
    const draw = () => {
      const W = s.clientWidth,
        H = s.clientHeight,
        l = 28,
        r = 14,
        t = 14,
        b = 26;
      if (!W) return;
      const X = (k) => l + (k * (W - l - r)) / 6,
        Y = (m) => t + ((10 - m) / 9) * (H - t - b);
      const pts = L.map((x, k) => (x ? [X(k), Y(x.mood), x.mood] : null)),
        bp = L.map((x, k) => (x && x.before != null ? [X(k), Y(x.before)] : null));
      s.innerHTML =
        [1, 5, 10]
          .map(
            (v) =>
              `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#f3dbe5"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`,
          )
          .join("") +
        `<path d="${bp
          .filter(Boolean)
          .map((p, k) => (k ? "L" : "M") + p[0] + " " + p[1])
          .join(
            "",
          )}" fill="none" stroke="#c4adf2" stroke-width="2.5" stroke-dasharray="6 5"/><path d="${pts
          .filter(Boolean)
          .map((p, k) => (k ? "L" : "M") + p[0] + " " + p[1])
          .join("")}" fill="none" stroke="#e5577e" stroke-width="3" stroke-linejoin="round"/>` +
        pts
          .map(
            (p, k) =>
              (p
                ? `<circle cx="${p[0]}" cy="${p[1]}" r="${best && best.d === k + 1 ? 8 : 5}" fill="${best && best.d === k + 1 ? "#ffe28a" : "#e5577e"}" stroke="#3b2340" stroke-width="${best && best.d === k + 1 ? 2 : 0}"/>`
                : "") +
              `<text x="${X(k)}" y="${H - 6}" text-anchor="middle">${W < 400 ? k + 1 : "Day " + (k + 1)}</text>`,
          )
          .join("");
    };
    const ro = new ResizeObserver(draw);
    ro.observe(s);
  }
  /* ---------- Makan Wrapped recap ---------- */
  function wrapped() {
    strip();
    const L = [1, 2, 3, 4, 5, 6, 7].map((d) => (st.log[d] ? { d, ...st.log[d] } : null));
    const got = L.filter(Boolean),
      did = got.filter((x) => x.did !== "Skipped");
    const withB = got.filter((x) => x.before != null && x.did !== "Skipped"),
      boost = withB.length ? withB.reduce((a, x) => a + x.mood - x.before, 0) / withB.length : null;
    const best = got.length ? got.reduce((a, b) => (b.mood > a.mood ? b : a)) : null;
    const forms = {};
    got.forEach((x) => {
      const f = DAYS[x.d - 1].form;
      (forms[f] = forms[f] || []).push(x.mood);
    });
    const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    const style = Object.entries(forms)
      .map(([f, a]) => [f, avg(a)])
      .sort((a, b) => b[1] - a[1])[0];
    const blurb = {
      "In the moment": "You savour best when you slow right down and stay in the bite.",
      "Looking back": "Memories hit different for you. Food is your time machine.",
      "Looking forward": "You love the hype. Half the joy is looking forward to it.",
    };
    const has = st.pre && st.post;
    const P = has ? [sum(st.pre, POS), sum(st.post, POS)] : 0,
      N = has ? [sum(st.pre, NEG), sum(st.post, NEG)] : 0;
    const arrow = (a, b) => (b > a ? "↑" : b < a ? "↓" : "→");
    const slides = [
      `<div class="slide s1"><span>Participant ${esc(st.code)}</span><h3>Your Makan Wrapped</h3><span class="big">${did.length}/7</span><p>tickets savoured this week. Swipe to see your week →</p></div>`,
      `<div class="slide s2"><h3>Your 7 bites</h3><div class="bites">${L.map((x, k) => `<div class="bite">${x && x.thumb ? `<img src="${x.thumb}" alt="">` : `<div class="ph">${k + 1}</div>`}<b>Day ${k + 1} · ${esc(DAYS[k].t)}</b>${x ? esc(x.food || "Skipped") : "Not logged"}</div>`).join("")}</div></div>`,
      `<div class="slide s3"><h3>Your mood week</h3>${best ? `<p>Best day: <b>Day ${best.d}, ${esc(DAYS[best.d - 1].t.toLowerCase())}</b> (${best.mood}/10${best.food ? ", " + esc(best.food) : ""})</p>` : ""}${boost != null ? `<p>After savouring, your mood went ${boost >= 0 ? "up" : "down"} by <b>${Math.abs(boost).toFixed(1)}</b> points on average.</p>` : ""}<div class="fig"><svg id="mch" role="img" aria-label="Mood before and after savouring, Day 1 to Day 7"></svg></div><p style="font-size:14px;margin:0"><span style="color:#e5577e">━</span> after savouring · <span style="color:#a98be0">┅</span> before</p></div>`,
      `<div class="slide s4"><h3>Your savouring style</h3>${style ? `<span class="big" style="font-size:clamp(34px,9vw,54px)">${esc(style[0])}</span><p>${blurb[style[0]]}</p><p>Average mood on those days: <b>${style[1].toFixed(1)}/10</b></p>` : "<p>Log a few days to find your style.</p>"}</div>`,
      `<div class="slide s5"><h3>Before → after</h3>${has ? `<div class="ba"><div>Good feelings<b>${P[0]} ${arrow(P[0], P[1])} ${P[1]}</b></div><div>Bad feelings<b>${N[0]} ${arrow(N[0], N[1])} ${N[1]}</b></div><div>Balance<b>${P[0] - N[0]} ${arrow(P[0] - N[0], P[1] - N[1])} ${P[1] - N[1]}</b></div></div><p>Balance is good feelings minus bad feelings, from your Day 0 and final check-in answers.</p>` : "<p>Finish Day 0 and the final check-in to see this.</p>"}</div>`,
      `<div class="slide s6"><h3>Thank you for savouring with us 💗</h3><p>Screenshot your Wrapped if you like! We really appreciate you taking part, and we hope this was fun.</p><p>Keep slowing down for the good bites. 🍜</p><p style="font-size:14px;opacity:.8">Group results are only ever shared as averages, never yours alone.</p></div>`,
    ];
    view.innerHTML = `<div class="deck" id="deck" tabindex="0" aria-label="Your Makan Wrapped, ${slides.length} slides">${slides.join("")}</div>
 <div class="nav"><button class="ghost" id="pv2">Back</button><div class="dots" id="dots">${slides.map((_, k) => `<i${k ? "" : ' class="on"'}></i>`).join("")}</div><button id="nx2">Next</button></div>`;
    const deck = $("deck"),
      dots = [...$("dots").children];
    const at = () => Math.round(deck.scrollLeft / deck.clientWidth);
    const to = (k) =>
      deck.children[Math.max(0, Math.min(slides.length - 1, k))].scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "start",
      });
    $("pv2").onclick = () => to(at() - 1);
    $("nx2").onclick = () => to(at() + 1);
    deck.onkeydown = (e) => {
      if (e.key === "ArrowRight") to(at() + 1);
      if (e.key === "ArrowLeft") to(at() - 1);
    };
    deck.onscroll = () => dots.forEach((d, k) => d.classList.toggle("on", k === at()));
    const s = $("mch");
    moodChart(s, L, best);
  }
  /* ---------- My page ---------- */
  function streakOf() {
    let c = 0;
    for (let d = 7; d >= 1; d--) {
      if (st.done[d]) c++;
      else if (c) break;
    }
    return c;
  }
  function myPage() {
    cur = -1;
    strip();
    const L = [1, 2, 3, 4, 5, 6, 7].map((d) => (st.log[d] ? { d, ...st.log[d] } : null)),
      got = L.filter(Boolean);
    const best = got.length ? got.reduce((a, b) => (b.mood > a.mood ? b : a)) : null;
    const n = got.filter((x) => x.did !== "Skipped").length,
      streak = streakOf();
    view.innerHTML = `<h2>My Sip &amp; Savour</h2><p class="muted">Participant ${esc(st.code)} · only you can see this page</p>
 <div class="stats"><div><b>${n}/7</b>days savoured</div><div><b>${streak} 🔥</b>${streak === 1 ? "day" : "days"} in a row</div><div><b>${st.done[0] ? "✓" : "–"}</b>Day 0 check-in</div><div><b>${st.done[8] ? "✓" : "–"}</b>Final check-in</div></div>
 <h3 class="mh">My ticket collection</h3>
 <div class="coll">${DAYS.map((d, k) => {
   const x = st.log[k + 1];
   return `<button type="button" class="ct${x ? " got" : ""}" style="--c:${d.c}" data-i="${k + 1}">${x && x.thumb ? `<img src="${x.thumb}" alt="">` : `<span class="cn">${x ? "✓" : k + 1}</span>`}<span class="cl">${x ? esc(x.food || "Skipped") : "Day " + (k + 1)}</span></button>`;
 }).join("")}</div>
 ${got.length ? `<h3 class="mh">My mood so far</h3>${best ? `<p style="margin:0 0 6px">Favourite day so far: <b>Day ${best.d}, ${esc(DAYS[best.d - 1].t.toLowerCase())}</b> (${best.mood}/10)</p>` : ""}<div class="fig minifig"><svg id="mch" role="img" aria-label="Mood before and after, Day 1 to Day 7"></svg></div><p style="font-size:14px;margin:4px 0 0"><span style="color:#e5577e">━</span> after savouring · <span style="color:#a98be0">┅</span> before</p>` : `<p class="muted">Your mood chart appears after your first ticket.</p>`}
 ${st.done[8] ? `<div class="row"><button id="wr">Open my Makan Wrapped</button></div>` : ""}
 <div class="row"><button class="ghost" id="bk2">Back to today</button></div>`;
    view.querySelectorAll(".ct").forEach((b) => (b.onclick = () => open(+b.dataset.i)));
    if (got.length) moodChart($("mch"), L, best);
    if ($("wr")) $("wr").onclick = () => wrapped();
    $("bk2").onclick = () =>
      open(DEMO || !LOCK_DAYS ? firstOpen() : Math.max(0, Math.min(8, todayIdx())));
  }
  /* ---------- Navigation ---------- */
  // Opens a day: 0 = Day 0 check-in, 1 to 7 = tickets, 8 = final check-in.
  function open(i) {
    cur = i;
    strip();
    if (!st.code || !st.consent) return startView();
    if (!unlocked(i))
      return (view.innerHTML = `<h2>Still sealed 🔒</h2><p>${i === 8 ? "The final check-in" : "Day " + i + "'s ticket"} opens on ${opensOn(i)}. No peeking!</p>`);
    if (i === 8 && st.done[8]) return wrapped();
    if (i === 8 && !st.done[7] && !DEMO)
      return (view.innerHTML = `<h2>Almost there</h2><p>Finish your Day 7 ticket first, then do the final check-in.</p>`);
    if (st.done[i])
      return (view.innerHTML = `<h2>${i === 8 ? "Final check-in" : "Day " + i} is done ✓</h2><p class="muted">${i && i < 8 && st.log[i] ? `You had: ${esc(st.log[i].food || "(skipped)")} · mood ${st.log[i].mood}/10` : "Already submitted."}</p>`);
    if (i === 0 || i === 8) return survey(i);
    sealed(i);
  }
  $("strip").onclick = (e) => {
    const b = e.target.closest("[data-i]");
    if (b) open(+b.dataset.i);
  };
  $("mepg").onclick = () => myPage();
  $("switch").onclick = () => {
    st.consent = false;
    save();
    header();
    startView();
  };
  // Demo only: fills in a sample week so you can preview My page and the Wrapped.
  $("sample").onclick = () => {
    const food = [
      "Chicken rice from the canteen",
      "Ondeh-ondeh",
      "White Rabbit",
      "Fries with my CCA friends",
      "Teh peng",
      "Yong tau foo",
      "Mala xiang guo",
    ];
    const txt = [
      "Ate without my phone for once. The rice actually tastes like something when you pay attention.",
      "Eyes closed and the gula melaka just exploded. Kinda dramatic but I liked it.",
      "Reminded me of primary school recess. Sat with that for a bit.",
      "We laughed the whole time. Fries were cold, still good.",
      "Cold teh, rainy window, finally slow. Felt like a proper break.",
      "Texted my mum about it. She replied with five emojis lol.",
      "Planning prata on Saturday. Already excited.",
    ];
    st = fresh(st.code || "Y07");
    st.consent = true;
    st.pre = [3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 3];
    st.post = [4, 2, 4, 2, 4, 2, 4, 2, 2, 3, 2, 4];
    const bef = [5, 5, 6, 6, 5, 5, 6];
    [6, 6, 8, 7, 7, 6, 8].forEach((m, k) => {
      st.log[k + 1] = {
        did: k === 5 ? "Partly" : "Fully",
        food: food[k],
        mood: m,
        before: bef[k],
        txt: txt[k],
        thumb: "",
      };
      st.done[k + 1] = true;
      st.rev[k + 1] = true;
    });
    st.done[0] = st.done[8] = true;
    save();
    header();
    open(8);
  };
  header();
  open(
    st.code && st.consent
      ? DEMO || !LOCK_DAYS
        ? firstOpen()
        : Math.max(0, Math.min(8, todayIdx()))
      : 0,
  );
}
