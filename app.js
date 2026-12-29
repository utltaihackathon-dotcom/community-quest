(() => {
  // relay.mjs
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var hex = (a) => Array.from(a, (v) => v.toString(16).padStart(2, "0")).join("");
  var bytes = (s) => Uint8Array.from(s.match(/../g), (v) => parseInt(v, 16));
  var label = (k) => "cqXL/v2/" + k;
  var libs;
  var pair;
  var link;
  var base;
  var answer;
  var prepared;
  function script(url) {
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.onload = ok;
      s.onerror = fail;
      s.src = url;
      document.head.append(s);
    });
  }
  async function setup() {
    if (!libs) libs = Promise.all([script("https://cdn.jsdelivr.net/npm/tweetnacl@1.0.3/nacl-fast.min.js"), script("https://cdn.jsdelivr.net/npm/mqtt@5.10.3/dist/mqtt.min.js")]);
    await libs;
  }
  function pack(data, to) {
    const n = nacl.randomBytes(24), box = nacl.box(enc.encode(JSON.stringify(data)), n, bytes(to), pair.secretKey);
    return JSON.stringify([hex(pair.publicKey), hex(n), btoa(String.fromCharCode(...box))]);
  }
  var status = "";
  var active = "";
  function connection() {
    return status;
  }
  var endpoints = ["wss://mqtt.eclipseprojects.io/mqtt", "wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
  function run(topic, listen, num) {
    const client = mqtt.connect(endpoints[num], { reconnectPeriod: 5e3, connectTimeout: 7500, clean: true });
    client.on("error", () => {
    });
    client.on("message", (_, m) => {
      try {
        if (m.length > (listen ? 4e3 : 44e3)) return;
        let [from, nonce, str] = JSON.parse(dec.decode(m));
        if (!/^[a-f0-9]{64}$/.test(from) || !listen && from !== base) return;
        const data = nacl.box.open(Uint8Array.from(atob(str), (v) => v.charCodeAt(0)), bytes(nonce), bytes(from), pair.secretKey);
        if (!data) return;
        const { id, value } = JSON.parse(dec.decode(data));
        if (!/^[a-f0-9]{20}$/.test(id)) return;
        if (listen) client.publish(label(from), pack({ id, value: listen(value) }, from));
        else if (answer?.id === id) answer.done(value);
      } catch {
      }
    });
    return new Promise((ok, fail) => {
      const t = setTimeout(() => {
        client.end(true);
        fail(Error("Relay unavailable"));
      }, 8e3);
      client.on("connect", () => client.subscribe(topic, (e, grant) => {
        clearTimeout(t);
        if (e || !grant?.length || grant[0].qos === 128) {
          client.end(true);
          fail(Error("Relay unavailable"));
          return;
        }
        if (listen && link && link !== client) {
          client.end(true);
          return;
        }
        link = client;
        active = String(num);
        status = "QR relay connected";
        ok();
      }));
      client.on("offline", () => {
        if (link === client) status = "Relay reconnecting\u2026";
      });
    });
  }
  async function serve(code2, listen) {
    await setup();
    let saved = sessionStorage.getItem("key-" + code2);
    pair = saved ? nacl.box.keyPair.fromSecretKey(bytes(saved)) : nacl.box.keyPair();
    sessionStorage.setItem("key-" + code2, hex(pair.secretKey));
    base = hex(pair.publicKey);
    status = "Connecting QR relay\u2026";
    try {
      await Promise.any(endpoints.map((_, i) => run(label(base), listen, i)));
    } catch {
      status = "Direct connection only";
    }
  }
  function suffix() {
    return active ? "#" + base + active : "";
  }
  async function relay(value) {
    if (!prepared) prepared = (async () => {
      await setup();
      pair = nacl.box.keyPair();
      base = location.hash.slice(1, 65);
      await run(label(hex(pair.publicKey)), null, Number(location.hash.slice(-1)));
    })();
    await prepared;
    return new Promise((ok, fail) => {
      const id = hex(nacl.randomBytes(10));
      const t = setTimeout(() => fail(Error("Host unreachable")), 4500);
      answer = { id, done: (v) => {
        clearTimeout(t);
        ok(v);
      } };
      link.publish(label(base), pack({ id, value }, base));
    });
  }

  // questions.mjs
  var questions = [
    ["The school fair", "Which plan prevents the most disposable cup waste at tomorrow\u2019s fair?", "More labelled bins|Washable cups with a return desk|A cleanup after the fair|Thinner paper cups", 1, "Reusing cups prevents waste before it reaches a bin.", 0],
    ["A place for everyone", "The hall has steps. A neighbour uses a wheelchair. What should the organisers do before sending invitations?", "Offer a recording|Ask volunteers to carry the chair|Arrange a separate meeting|Verify a step-free route, seating and accessible toilet", 3, "Check the whole visit, from arrival to participation.", 1],
    ["A message goes viral", "A forwarded photo claims the park will close tomorrow. What gives the strongest confirmation?", "Check the current council notice for that park and date|Find the oldest forward|Count how many groups shared it|Ask for a clearer photo", 0, "A real notice can be old or refer to a different park.", 2],
    ["Monsoon warning", "Water runs downhill from the school past the market to the lake. The school and market are flooded, but the lake inlet is dry. Where should the crew check first?", "Above the school|Between school and market|Between market and lake|Beyond the lake", 2, "A blockage after the market can back water up at both sites while leaving the inlet dry.", 3, "Flood"],
    ["Who gets a say?", "An app poll shows 82% support for parking over a playground. Only owners have accounts. Tenants occupy 40% of homes. Which change best addresses the bias?", "Poll twice as many owners|Sample owners and tenants in proportion to occupancy|Keep the same poll open longer|Require 85% approval", 1, "More responses from the same restricted group still exclude tenants.", 2],
    ["A cooler walk", "Two equal-cost shade projects compete. Market Road has 600 walkers, 70% already shaded. School Road has 350 walkers, 20% shaded. Which project newly shades more walkers, and by how many?", "Market by 250|School by 170|School by 100|Market by 100", 2, "Market adds 180 shaded walks. School adds 280.", 1],
    ["The quiet helpline", "Complaints fell 60% after reporting moved online. Which evidence most directly tests whether the streets actually improved?", "Repeat an independent inspection of the same streets using the same checklist|Compare app ratings|Count app downloads|Ask only people who filed a complaint", 0, "A repeat inspection measures conditions independently of access to the reporting channel.", 3],
    ["Overflow at the depot", "Last year we recycled 40% of 100 tonnes. This year we recycled 55% of 150 tonnes. All remaining waste goes to landfill. How did landfill tonnage change?", "Down 15%|Up 7.5%|Down 12.5%|Up 12.5%", 3, "Landfill rose from 60 to 67.5 tonnes. The extra 7.5 tonnes are 12.5% of 60.", 0, "Waste"],
    ["The missing voices", "Half of households rent. In a survey, 90 of 100 owners and 20 of 50 tenants support the plan. If each group represents half the community, what is the weighted support?", "73.3%|65%|55%|70%", 1, "The two group rates are 90% and 40%. Give each half the weight.", 2],
    ["Repair sequence", "The crew must inspect before digging, test after repairs and restore paving last. Which schedule leaves the fewest days of open road? Each task takes one day. No work on weekends. Repairs follow digging.", "Dig Thu, repair Fri, test Mon, pave Tue|Dig Wed, repair Thu, test Fri, pave Mon|Dig Tue, repair Wed, test Thu, pave Fri|Dig Fri, repair Mon, test Tue, pave Wed", 2, "Inspect Monday. Tuesday through Friday avoids leaving a trench open over the weekend.", 3],
    ["The water budget", "Three blocks have 100, 200 and 300 residents. They get 120, 80 and 40 litres per person daily, respectively. Redistribute without losses to maximise the smallest per-person share. What is it?", "66\u2154 litres|80 litres|60 litres|73\u2153 litres", 0, "12,000 + 16,000 + 12,000 gives 40,000 litres for 600 people.", 1],
    ["Heatwave response", "Two cooling centres serve 240 and 210 residents, including 90 who can reach both. A third reaches 150, of whom 70 already have access. How many distinct residents can now reach a centre?", "510|420|450|440", 3, "Count the overlap once. 240 + 210 \u2212 90 + 150 \u2212 70 = 440.", 1, "Heat"],
    ["The \u20B910 lakh limit", "Projects show cost \u2192 annual savings in lakhs. Drains 6 \u2192 9, solar 4 \u2192 3, leaks 5 \u2192 8, waste 5 \u2192 5. Fixing leaks reduces the waste project\u2019s savings by 2. Which affordable pair saves most?", "Leaks + waste|Drains + solar|Solar + leaks|Solar + waste", 1, "Drains and solar save 12. The interaction reduces leaks and waste to 11. Solar and leaks also save 11.", 3],
    ["Did the campaign work?", "Litter counts fell from 120 to 72 on campaign streets and 100 to 70 on comparison streets. Assuming the same proportional trend without the campaign, how many fewer items than expected were found on campaign streets?", "18|48|12|10", 2, "A 30% drop would take 120 to 84. The observed count was another 12 lower.", 0],
    ["The majority puzzle", "45 voters rank park, buses, library. 35 rank buses, library, park. 20 rank library, buses, park. Which option wins a head-to-head vote against each alternative?", "Buses|Park|Library|No option", 0, "Buses beat the park 55\u201345 and the library 80\u201320, even though the park has more first choices.", 2],
    ["The final council", "Each proposal costs the last project grant. Which legacy should your town choose? The largest vote wins. Ties share the upgrade.", "Restore the lake|Open a community kitchen|Build a public forum|Upgrade the bus network", -1, "A vote picks a priority. Whose needs will still need attention next year?", 0, "Vote"]
  ];

  // game.mjs
  var clamp = (n) => Math.max(0, Math.min(100, n));
  function create(host2, short) {
    return { host: host2, phase: "lobby", order: short ? [0, 3, 4, 7, 10, 11, 14, 15] : questions.map((_, i) => i), i: -1, p: {}, meters: [50, 50, 50, 50], cash: 10, saved: 0, history: [] };
  }
  function apply(r, b, now) {
    const { token: token2, act } = b, h = r.host === token2, p = r.p[token2], q = questions[r.order[r.i]];
    if (!/^[\da-f-]{36}$/.test(token2)) throw Error("Invalid session");
    if (act === "join" && !p && !h) {
      if (r.phase === "done" || Object.keys(r.p).length >= 100) throw Error("Room closed or full");
      let name = String(b.name || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 16);
      if (!name || Object.values(r.p).some((x) => x.name.toLowerCase() === name.toLowerCase())) throw Error("Choose another nickname");
      r.p[token2] = { name, icon: Math.min(5, Math.abs(b.icon | 0)), score: 0, streak: 0, from: r.i + 1, a: null };
      return;
    }
    if (!h && !p) throw Error("Please join again");
    if (act === "read" || act === "join") return;
    if (r.i !== b.i || r.phase !== b.phase) throw Error("Round changed");
    if (act === "answer" && p && r.phase === "question" && p.from <= r.i && p.a === null && !r.pause && now <= r.end && [0, 1, 2, 3].includes(b.a)) {
      p.a = b.a;
      p.bonus = Math.round(200 * (r.end - now) / r.duration);
      return;
    }
    if (!h) throw Error("Answer locked");
    if (act === "kick" && r.phase === "lobby") {
      delete r.p[b.id];
      return;
    }
    if (act === "pause" && r.phase === "question" && (r.pause || now < r.end)) {
      if (r.pause) {
        r.end = now + r.pause;
        r.pause = 0;
      } else r.pause = r.end - now;
      return;
    }
    if (act !== "next" || !Object.keys(r.p).length) throw Error("Waiting for players");
    if (r.phase === "question") {
      let voters = Object.values(r.p).filter((x) => x.from <= r.i), counts = [0, 0, 0, 0], ans = q[3], vote = ans < 0, crisis = !!q[6] && !vote;
      for (let x of voters) {
        if (x.a !== null) counts[x.a]++;
        x.gain = 0;
        if (!vote) {
          x.streak = x.a === ans ? x.streak + 1 : 0;
          if (x.streak) x.gain = 800 + x.bonus + (x.streak % 3 === 0 ? 100 : 0);
          x.score += x.gain;
        }
      }
      const pct = vote ? 0 : Math.floor(100 * counts[ans] / voters.length), win = pct >= 60, delta = vote ? 8 : pct >= 90 ? 16 : pct >= 75 ? 12 : win ? 7 : pct >= 45 ? -3 : pct >= 25 ? -8 : -14;
      const targets = vote ? counts.flatMap((n, i) => n && n === Math.max(...counts) ? [i] : []) : [q[5], (q[5] + 1) % 4];
      if (crisis && win) r.saved++;
      if (!vote && !win) r.cash = Math.max(0, r.cash - (crisis ? 3 : 1));
      const before = [...r.meters];
      targets.forEach((j, k) => r.meters[j] = clamp(r.meters[j] + Math.round(delta * (vote ? 1 / targets.length : k ? 0.5 : 1) * (r.order.length === 8 ? 2 : 1) * (crisis ? 1.5 : 1))));
      r.result = { pct, counts, delta, targets, before, ans, why: q[4] };
      r.history.push(r.meters.slice());
      r.phase = "result";
      r.pause = 0;
    } else if (r.phase === "lobby" || r.phase === "result") {
      if (++r.i === r.order.length) {
        r.i--;
        r.phase = "done";
        return;
      }
      for (const x of Object.values(r.p)) {
        x.a = null;
        x.gain = 0;
      }
      r.phase = "question";
      let j = r.order[r.i];
      r.duration = (j === 15 ? 30 : j < 4 ? 25 : j < 8 ? 40 : 60) * 1e3;
      r.end = now + r.duration;
      r.result = null;
    }
  }
  function view(r, t) {
    const { host: host2, p, order, ...v } = r, h = host2 === t, q = questions[order[r.i]], me = p[t];
    v.players = Object.entries(p).map(([id, x]) => ({ name: x.name, icon: x.icon, score: x.score, id: h && r.phase === "lobby" ? id : void 0 })).sort((a, b) => b.score - a.score);
    v.total = order.length;
    v.h = h;
    v.me = me && { ...me, bonus: void 0 };
    v.n = Object.values(p).filter((x) => x.from <= r.i).length;
    v.votes = Object.values(p).filter((x) => x.a !== null).length;
    if (q) v.q = { title: q[0], text: q[1], opts: q[2].split("|"), meter: q[5], type: q[6], level: ["Easy", "Medium", "Hard", "Expert"][Math.floor(order[r.i] / 4)] };
    return v;
  }

  // peers.mjs
  var broker;
  var room;
  var conn;
  var code;
  var loading;
  function library() {
    if (window.Peer) return Promise.resolve();
    if (!loading) loading = new Promise((ok, fail) => {
      const tag = document.createElement("script");
      tag.src = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
      tag.onload = ok;
      tag.onerror = () => {
        loading = null;
        fail(Error("Cannot load live play. Try Classroom mode."));
      };
      document.head.append(tag);
    });
    return loading;
  }
  var peerID = (pin2) => "cqXL-utltai-v1-" + pin2;
  function hostReply(b, local) {
    try {
      if (!local) {
        if (!["join", "answer", "read"].includes(b.act) || typeof b.token !== "string" || !/^[0-9a-f-]{36}$/.test(b.token) || b.token === room.host) throw Error("Invalid request");
        if (b.act === "join" && (typeof b.name !== "string" || b.name.length > 32)) throw Error("Check your nickname");
      }
      apply(room, b, Date.now());
      if (b.act !== "read") try {
        sessionStorage.setItem("host-" + code, JSON.stringify(room));
      } catch {
      }
      return { ...view(room, b.token), pin: code, time: Date.now() };
    } catch (e) {
      return { error: e.message };
    }
  }
  function openPeer(id) {
    return new Promise((ok, fail) => {
      const p = new window.Peer(id, { secure: true, debug: 0 });
      const timeout = setTimeout(() => {
        p.destroy();
        fail(Error("Live rooms unavailable. Try Classroom mode."));
      }, 12e3);
      p.once("open", () => {
        clearTimeout(timeout);
        ok(p);
      });
      p.on("disconnected", () => {
        if (!p.destroyed) try {
          p.reconnect();
        } catch {
        }
      });
      p.on("error", (e) => {
        clearTimeout(timeout);
        fail(Error(e.type === "unavailable-id" ? "PIN in use. Try again." : "Could not reach room. Check PIN or network."));
      });
    });
  }
  async function host(b, saved) {
    code = saved ? b.pin : String(1e5 + crypto.getRandomValues(new Uint32Array(1))[0] % 9e5);
    broker = await openPeer(peerID(code));
    room = saved || create(b.token, b.short);
    if (typeof document.head !== "undefined") serve(code, (value) => hostReply(value, false)).catch(() => {
    });
    broker.on("connection", (c) => c.on("data", (raw) => {
      if (typeof raw !== "string" || raw.length > 1500) return;
      try {
        c.send(JSON.stringify(hostReply(JSON.parse(raw), false)));
      } catch {
      }
    }));
    try {
      sessionStorage.setItem("host-" + code, JSON.stringify(room));
    } catch {
    }
    return hostReply({ ...b, act: "read" }, true);
  }
  async function request(b) {
    await library();
    if (b.act === "create") return host(b);
    if (room) return hostReply(b, true);
    let old;
    try {
      old = JSON.parse(sessionStorage.getItem("host-" + b.pin));
    } catch {
    }
    if (old?.host === b.token) return host(b, old);
    if (/^#[a-f0-9]{64}[0-2]$/.test(location.hash) && !conn?.open) {
      try {
        return await relay(b);
      } catch {
      }
    }
    if (!broker || broker.destroyed) broker = await openPeer(void 0);
    if (!conn?.open || code !== b.pin) {
      code = b.pin;
      conn?.close();
      conn = broker.connect(peerID(code), { reliable: true, serialization: "json" });
      await new Promise((ok, fail) => {
        const t = setTimeout(() => {
          conn.close();
          fail(Error("No connection. Check the PIN and keep the host tab open."));
        }, 9e3);
        conn.once("open", () => {
          clearTimeout(t);
          ok();
        });
        conn.once("error", () => {
          clearTimeout(t);
          fail(Error("Could not join this room."));
        });
      });
    }
    return new Promise((ok, fail) => {
      const t = setTimeout(() => {
        conn.close();
        fail(Error("Reconnecting to the host\u2026"));
      }, 6e3);
      conn.once("data", (raw) => {
        clearTimeout(t);
        try {
          ok(JSON.parse(raw));
        } catch {
          fail(Error("Invalid response"));
        }
      });
      conn.send(JSON.stringify(b));
    });
  }

  // pages-src.js
  var $ = (s) => document.querySelector(s);
  var main = $("main");
  var status2 = $("#status");
  var offline = location.protocol === "file:";
  var icons = ["\u{1F98A}", "\u{1F43C}", "\u{1F428}", "\u{1F981}", "\u{1F438}", "\u{1F42F}"];
  var names = ["Environment", "Wellbeing", "Trust", "Infrastructure"];
  var uuid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("").replace(/^(........)(....)(....)(....)/, "$1-$2-$3-$4-");
  var token = uuid();
  var pin = new URLSearchParams(location.search).get("pin") || "";
  var practice;
  var icon = 0;
  var state;
  var busy = false;
  var screen = "";
  var offset = 0;
  var alertTimer;
  var loadingCity = false;
  try {
    token = sessionStorage.getItem("cq") || token;
    sessionStorage.setItem("cq", token);
  } catch {
  }
  var mean = (m) => Math.round(m.reduce((a, b) => a + b, 0) / 4);
  function msg(s) {
    $("#alert").textContent = s;
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => $("#alert").textContent = "", 4e3);
  }
  function city() {
    if (loadingCity || document.body.classList.contains("phone")) return;
    loadingCity = true;
    if (offline) {
      const script2 = document.createElement("script");
      script2.textContent = document.getElementById("citySource").textContent;
      document.body.append(script2);
    } else {
      const script2 = document.createElement("script");
      script2.src = "./city.js";
      document.body.append(script2);
    }
  }
  $("#home").onclick = () => {
    if (!state || state.phase === "done" || confirm("Leave this game screen?")) location.href = location.pathname;
  };
  $("#full").onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  $("#help").onclick = () => $("dialog").showModal();
  var btn = (id, t, cl = "") => '<button id="' + id + '" class="' + cl + '">' + t + "</button>";
  var classroom = false;
  var map = $("#town");
  $("#bigger").onclick = () => {
    const open = document.documentElement.classList.toggle("expanded");
    $("#bigger").textContent = open ? "Back to game" : "Expand map";
  };
  document.onkeydown = (e) => {
    if (e.key === "Escape" && document.documentElement.classList.contains("expanded")) $("#bigger").click();
  };
  function zoom(z) {
    map.dataset.zoom = Math.min(2.5, Math.max(1, z));
    map.style.setProperty("--zoom", map.dataset.zoom);
  }
  $("#zin").onclick = () => zoom(Number(map.dataset.zoom || 1) + 0.25);
  $("#zout").onclick = () => zoom(Number(map.dataset.zoom || 1) - 0.25);
  $("#fit").onclick = () => zoom(1);
  function start() {
    document.body.className = "";
    main.innerHTML = '<span class="tag">\u2605 &nbsp; Global Perspectives</span><h1>Community<br><em>Quest</em></h1><p class="lead">One town. A room full of decisions.<br>Can you lift its score to 80%?</p><div class="row actions">' + (offline ? btn("classroom", "Classroom", "primary") + btn("practice", "Play solo", "light") : btn("host", "Host a game \u2192", "primary") + btn("join", "Join a game", "light")) + "</div>" + (offline ? "<small>No internet needed \u2022 16 rounds</small>" : btn("practice", "Play solo", "plain link") + " &nbsp; " + btn("classroom", "Classroom", "plain link"));
    city();
  }
  function join() {
    document.body.className = "phone";
    main.innerHTML = '<h2>Join the town</h2><form><label>Game PIN<input id="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 digits" required></label><label>Nickname<input id="nick" required maxlength="16" placeholder="Choose a nickname"></label>Use a nickname only. Your answers go to the host directly or through an encrypted relay.<br>Pick your avatar<div class="chips">' + icons.map((a, i) => '<button type="button" data-icon="' + i + '" class="' + (i ? "" : "chosen") + '">' + a + "</button>").join("") + '</div><button class="primary">Join game \u2192</button></form>';
    $("#code").value = pin;
    main.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      pin = $("#code").value;
      send("join", { name: $("#nick").value, icon });
    };
  }
  function qr() {
    const code2 = new QR(0, 1), url = location.origin + location.pathname + "?pin=" + pin + suffix();
    code2.addData(url);
    code2.make();
    let d = "", n = code2.getModuleCount();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (code2.isDark(i, j)) d += "M" + (j + 4) + " " + (i + 4) + "h1v1h-1z";
    return '<svg class="qr" aria-label="Scan to join" viewBox="0 0 ' + (n + 8) + " " + (n + 8) + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="' + d + '"/></svg>';
  }
  function meters(s) {
    return '<div class="score">Town score \xB7 ' + mean(s.meters) + "% <b>\u20B9" + s.cash + 'L left</b></div><div class="bar"><i style="width:' + mean(s.meters) + '%"></i></div><div class="meters">' + s.meters.map((v, i) => "<div>" + names[i] + " <b>" + v + '%</b><div class="bar"><i style="width:' + v + "%;background:" + ["#6caf42", "#f4735c", "#45aaa5", "#6695ef"][i] + '"></i></div></div>').join("") + "</div><small>Crises solved " + s.saved + "/3 \xB7 Goal 80%</small>";
  }
  function render(s) {
    state = window.state = s;
    let { h, phase, q, result: r, me, players, i, total } = s, host2 = h || practice, phone = !host2, question = phase === "question", done = phase === "done", vote = q?.type === "Vote";
    document.body.className = "play" + (phone ? " phone" : "") + (r?.delta < 0 ? " negative" : "");
    if (host2) city();
    let k = JSON.stringify([connection(), suffix(), phase, i, s.pause, s.votes, players.length, me?.a, players[0]?.name, s.end]);
    if (screen === k) return;
    if (h && !practice && suffix() && !location.hash) history.replaceState(null, "", "?pin=" + pin + suffix());
    screen = k;
    status2.innerHTML = phone || phase === "lobby" ? "" : meters(s);
    let board = players.slice(0, 5).map((x, j) => '<div class="score">' + (j + 1) + ". " + icons[x.icon] + " " + x.name + "<b>" + x.score + " pts</b></div>").join("");
    if (phase === "lobby") {
      main.innerHTML = host2 ? '<span class="tag">Lobby \xB7 ' + total + " rounds</span> <small>" + connection() + '</small><h2>Scan to join</h2><div class="row">' + qr() + '<div><small>Game PIN</small><div class="pin">' + pin + "</div>" + btn("copy", "Copy join link", "plain link") + "</div></div><b>" + players.length + ' joined</b> \xB7 Tap a name to remove<div class="chips">' + players.map((x) => '<button data-kick="' + x.id + '">' + icons[x.icon] + " " + x.name + " \xD7</button>").join("") + '</div><button id="next" class="primary" ' + (!players.length ? "disabled" : "") + ">Start game \u2192</button>" : "<h2>" + icons[me.icon] + " You\u2019re in, " + me.name + '!</h2><p>Waiting for the host to start.</p><div class="chips">' + players.map((x) => "<span>" + icons[x.icon] + " " + x.name + "</span>").join("") + "</div>";
      return;
    }
    let head = '<div class="row"><small>' + (classroom ? "Classroom" : practice ? "Practice" : h ? "PIN " + pin : icons[me.icon] + " " + me.score + " pts") + " \xB7 " + (i + 1) + " / " + total + '</small><span class="tag">' + (vote ? "Council vote" : q.level + (q.type ? " \xB7 " + q.type + " crisis" : "")) + "</span>" + (question && !classroom ? '<b id="clock"></b>' : "") + "</div>";
    if (done) {
      let ok = mean(s.meters) >= 80 && Math.min(...s.meters) >= 60 && s.cash > 0 && s.saved === 3;
      main.innerHTML = '<span class="tag">Year in review</span><h2>' + (ok ? "Model town!" : "Town score \xB7 " + mean(s.meters) + "%") + "</h2><p>" + (ok ? "Every goal met. Your council made it!" : "Targets were 80% overall, 60% in each area, all three crises solved and money left.") + "</p>" + (phone ? meters(s) : "") + (classroom ? "" : "<h3>Top citizens</h3>" + board) + "<p>My Community, My Responsibility</p>" + btn("home2", "Play again \u2192", "primary");
      return;
    }
    let wait = me?.from > i;
    let opts = '<div class="opts">' + q.opts.map((a, j) => '<button class="opt ' + (r && (vote ? r.targets.includes(j) : r.ans === j) ? "correct" : me?.a === j ? "selected" : "") + '" data-answer="' + j + '" ' + (h || wait || !question || me?.a != null || s.pause ? "disabled" : "") + "><b>" + "ABCD"[j] + "</b>" + a + (r ? "<strong>" + r.counts[j] + "</strong>" : "") + "</button>").join("") + "</div>";
    if (question && classroom) {
      main.innerHTML = head + "<h2>" + q.title + "</h2><h3>" + q.text + "</h3>" + opts + '<p>Count raised hands for each answer.</p><div class="tally">' + Array.from("ABCD", (c) => "<label>" + c + '<input id="n' + c + '" type="number" min="0" max="100" inputmode="numeric" placeholder="0"></label>').join("") + "</div>" + btn("count", "Reveal results \u2192", "primary");
      return;
    }
    if (question) {
      main.innerHTML = head + "<h2>" + q.title + "</h2><h3>" + q.text + "</h3>" + opts + '<div class="row"><b>' + (wait ? "You\u2019ll play next round" : s.pause ? "Paused" : me?.a != null ? "Answer locked \u2713" : s.votes + " / " + s.n + " answered") + "</b>" + (h ? btn("pause", s.pause ? "Resume" : "Pause", "light") + btn("next", "Reveal \u2192", "primary") : "") + "</div>" + (phone ? meters(s) : "");
      tick();
    } else {
      const changed = s.meters.flatMap((v, j) => v === r.before[j] ? [] : [names[j] + " " + (v > r.before[j] ? "+" : "") + (v - r.before[j])]).join(" \xB7 ");
      main.innerHTML = head + '<h2 class="' + (r.delta > 0 ? "good" : "bad") + '">' + (vote ? r.targets.length ? r.targets.map((j) => q.opts[j]).join(" + ") : "No votes cast" : r.pct + "% correct \xB7 " + (r.delta > 0 ? "Town improves!" : "Setback")) + "</h2><h3>" + changed + "</h3>" + (me && !vote ? "<b>" + (me.gain ? "Correct! +" + me.gain + " pts \xB7 Streak " + me.streak : "No points this time") + "</b>" : "") + opts + "<p>" + r.why + "</p>" + (host2 ? btn("next", i === total - 1 ? "Show final results \u2192" : "Next round \u2192", "primary") : "<p>Waiting for the host\u2026</p>" + meters(s)) + (classroom ? "" : "<details><summary>Leaderboard</summary>" + board + "</details>");
    }
  }
  function tick() {
    const clock = $("#clock");
    if (!clock || !state) return;
    let left = Math.max(0, Math.ceil((state.pause || state.end - Date.now() - offset) / 1e3));
    clock.textContent = left + "s";
    clock.className = left <= 8 ? "bad" : "";
    if (!left && state.phase === "question") {
      document.querySelectorAll(".opt").forEach((b) => b.disabled = true);
      if (!busy && (state.h || practice)) send("next");
    }
  }
  async function send(act, extra = {}) {
    if (busy && act === "read") return;
    if (busy === "read" && act !== "read") {
      const current = state;
      setTimeout(() => {
        if (current?.i === state?.i && current?.phase === state?.phase) send(act, extra);
      }, 100);
      return;
    }
    let b = { act, token, pin, i: state?.i, phase: state?.phase, ...extra };
    if (practice) {
      if (act === "read") return;
      try {
        apply(practice, act === "next" ? { ...b, token: practice.host } : b, Date.now());
        if (act === "answer") apply(practice, { ...b, token: practice.host, act: "next" }, Date.now());
        render(view(practice, token));
      } catch (e) {
        msg(e.message);
      }
      return;
    }
    if (busy) return;
    busy = act;
    if (act === "join") main.querySelector("form button:last-child").textContent = "Joining\u2026";
    if (act === "create") $("#create").textContent = "Connecting\u2026";
    try {
      let s = await request(b);
      if (!s.error) s = JSON.parse(JSON.stringify(s), (key, v) => typeof v === "string" ? v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;") : v);
      if (s.error) {
        if (!state && pin && !$("#nick")) join();
        if (s.error !== "Please join again") msg(s.error);
        return;
      }
      if (act === "create" || act === "join") {
        pin = s.pin;
        try {
          sessionStorage.setItem("joined-" + pin, "1");
        } catch {
        }
        history.replaceState(null, "", "?pin=" + pin + location.hash);
      }
      offset = s.time - Date.now();
      render(s);
    } catch (e) {
      msg(e.message);
      if (!state && pin && !$("#nick")) join();
    } finally {
      busy = false;
      if ($("#nick")) main.querySelector("form button:last-child").textContent = "Join game \u2192";
      if ($("#create")) $("#create").textContent = "Open lobby \u2192";
    }
  }
  main.onclick = async (e) => {
    let el = e.target.closest("button");
    if (!el) return;
    let d = el.dataset, id = el.id;
    if (id === "classroom") {
      classroom = true;
      practice = create(token, false);
      apply(practice, { act: "join", token: uuid(), name: "Room", icon: 0 }, Date.now());
      apply(practice, { act: "next", token, phase: "lobby", i: -1 }, Date.now());
      render(view(practice, token));
    }
    if (id === "count") {
      const ns = Array.from("ABCD", (c) => Number($("#n" + c).value || 0)), sum = ns.reduce((a, b) => a + b, 0);
      if (!sum || sum > 100 || ns.some((n) => !Number.isInteger(n) || n < 0)) return msg("Enter whole numbers totalling 1 to 100 votes.");
      practice.p = {};
      ns.forEach((n, a) => {
        for (let j = 0; j < n; j++) practice.p[uuid()] = { a, from: 0, score: 0, streak: 0, bonus: 0, name: "Vote", icon: 0 };
      });
      send("next");
    }
    if (id === "host") {
      main.innerHTML = '<h2>Host a game</h2><p>Keep this tab open. Phones use direct connections or an encrypted relay. Share the PIN only with your group.</p><select id="length"><option value="16">Full year \xB7 16 rounds</option><option value="8">Quick game \xB7 8 rounds</option></select>' + btn("create", "Open lobby \u2192", "primary");
      document.body.className = "play";
    }
    if (id === "create") send("create", { short: $("#length").value === "8" });
    if (id === "join") join();
    if (id === "practice") {
      practice = create(uuid(), false);
      apply(practice, { act: "join", token, name: "You", icon: 0 }, Date.now());
      apply(practice, { act: "next", token: practice.host, phase: "lobby", i: -1 }, Date.now());
      render(view(practice, token));
    }
    if (id === "home2") location.href = location.pathname;
    if (id === "pause" || id === "next") send(id);
    if (id === "copy") {
      let url = location.origin + location.pathname + "?pin=" + pin + suffix();
      try {
        await navigator.clipboard.writeText(url);
        msg("Join link copied");
      } catch {
        prompt("Copy join link", url);
      }
    }
    if (d.kick) send("kick", { id: d.kick });
    if (d.answer != null) send("answer", { a: +d.answer });
    if (d.icon != null) {
      icon = +d.icon;
      $(".chosen").classList.remove("chosen");
      el.classList.add("chosen");
    }
  };
  if (/^\d{6}$/.test(pin)) {
    let known = false;
    try {
      known = !!sessionStorage.getItem("host-" + pin) || !!sessionStorage.getItem("joined-" + pin);
    } catch {
    }
    if (known) send("read");
    else join();
  } else start();
  setInterval(() => {
    if (state && !practice && state.phase !== "done") send("read");
  }, 1450);
  setInterval(tick, 250);
})();
