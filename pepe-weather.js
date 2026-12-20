(() => {
  const panel = document.getElementById("pepe-weather-panel");
  if (!panel) return;
  const list = panel.querySelector(".pepe-days");
  const status = panel.querySelector(".pepe-weather-status");
  const note = panel.querySelector(".pepe-weather-note");
  const zone = "America/Sao_Paulo";
  const endpoint = "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=-23.0136&lon=-43.3052";
  const words = {
    pt: {
      intro: "Três dias de previsão, no horário do Rio.",
      pending: "A previsão aparece aqui quando estiver disponível.",
      loading: "Carregando a previsão do Pepê…",
      failed: "A previsão não carregou. Consulte o Climatempo no link abaixo.",
      note: "Para hoje, só as horas restantes. Valores calculados a partir da previsão horária.",
      source: "Dados horários do", today: "Hoje", list: "Previsão de três dias",
      sun: "Sol", mixed: "Sol entre nuvens", cloud: "Nublado", rain: "Chuva",
      storm: "Trovoadas", fog: "Neblina", max: "Máxima", min: "Mínima", rainTotal: "Chuva prevista"
    },
    en: {
      intro: "Three days of beach weather, in Rio local time.",
      pending: "Forecast data will appear here when available.",
      loading: "Loading the Pepê forecast…",
      failed: "The forecast did not load. Check Climatempo using the link below.",
      note: "Today covers the remaining hours. Daily figures are based on hourly forecasts.",
      source: "Hourly data from", today: "Today", list: "Three-day forecast",
      sun: "Sunny", mixed: "Partly cloudy", cloud: "Cloudy", rain: "Rain",
      storm: "Thunderstorms", fog: "Fog", max: "High", min: "Low", rainTotal: "Expected rainfall"
    }
  };
  const drawing = {
    sun: '<circle class="sun" cx="16" cy="16" r="6"/><path class="sun" d="M16 3v3m0 20v3M3 16h3m20 0h3M7 7l2 2m14 14 2 2M7 25l2-2m14-14 2-2"/>',
    mixed: '<path class="sun" d="M9 15a5.5 5.5 0 1 1 9-6M13 2v3M5 6l2 2m-5 5h3m15-9-2 2"/><path d="M9 26h14.5a4.5 4.5 0 1 0-.8-8.9 6 6 0 0 0-11.5 1.4A3.8 3.8 0 1 0 9 26Z"/>',
    cloud: '<path d="M8 24h15a5 5 0 0 0-.1-10 7 7 0 0 0-13.2 1A4.6 4.6 0 1 0 8 24Z"/>',
    rain: '<path d="M8 20h15a5 5 0 0 0-.1-10 7 7 0 0 0-13.2 1A4.6 4.6 0 1 0 8 20Z"/><path class="rain" d="m10 24-2 4m9-4-2 4m9-4-2 4"/>',
    storm: '<path d="M8 19h15a5 5 0 0 0-.1-10 7 7 0 0 0-13.2 1A4.6 4.6 0 1 0 8 19Z"/><path class="sun" d="m17 21-4 5h4l-2 4"/>',
    fog: '<path d="M8 17h15a4 4 0 0 0-.1-8 7 7 0 0 0-13.2 1A3.6 3.6 0 1 0 8 17Zm-3 5h22M8 27h16"/>'
  };
  let state = "pending";
  let daily = [];
  const dayFormat = new Intl.DateTimeFormat("en", {timeZone: zone, year:"numeric", month:"2-digit", day:"2-digit"});
  const hourFormat = new Intl.DateTimeFormat("en", {timeZone: zone, hour:"2-digit", hourCycle:"h23"});
  const dayKey = (date) => {
    const parts = Object.fromEntries(dayFormat.formatToParts(date).map(({type,value}) => [type,value]));
    return parts.year + "-" + parts.month + "-" + parts.day;
  };
  function condition(code = "") {
    if (/thunder/.test(code)) return "storm";
    if (/rain|sleet|snow/.test(code)) return "rain";
    if (/fog/.test(code)) return "fog";
    if (/clearsky/.test(code)) return "sun";
    if (/partlycloudy|fair/.test(code)) return "mixed";
    return "cloud";
  }
  function aggregate(payload) {
    const now = new Date();
    const firstHour = Math.floor(now.getTime() / 3600000) * 3600000;
    const updated = Date.parse(payload.properties?.meta?.updated_at);
    if (!Number.isFinite(updated) || firstHour - updated > 18 * 3600000) return [];
    const groups = new Map();
    for (const row of payload.properties?.timeseries || []) {
      const date = new Date(row.time);
      if (!Number.isFinite(date.getTime()) || date.getTime() < firstHour) continue;
      const temperature = row.data?.instant?.details?.air_temperature;
      const hour = row.data?.next_1_hours;
      const rain = hour?.details?.precipitation_amount;
      if (!Number.isFinite(temperature) || !Number.isFinite(rain)) continue;
      const key = dayKey(date);
      if (!groups.has(key)) {
        if (groups.size === 3) break;
        groups.set(key, {key,date,low:temperature,high:temperature,rain:0,symbols:{},nightSymbols:{}});
      }
      const day = groups.get(key);
      day.low = Math.min(temperature, day.low);
      day.high = Math.max(temperature, day.high);
      day.rain += rain;
      const localHour = Number(hourFormat.format(date));
      const bucket = localHour >= 7 && localHour < 19 ? day.symbols : day.nightSymbols;
      const symbol = condition(hour.summary?.symbol_code);
      bucket[symbol] = (bucket[symbol] || 0) + 1;
    }
    const result = Array.from(groups.values());
    return result[0]?.key === dayKey(now) ? result : [];
  }
  function element(tag,className,text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function draw() {
    const lang = document.documentElement.lang.startsWith("pt") ? "pt" : "en";
    const locale = lang === "pt" ? "pt-BR" : "en-GB";
    const copy = words[lang];
    for (const node of panel.querySelectorAll("[data-pepe-copy]")) {
      node.textContent = copy[node.dataset.pepeCopy];
    }
    status.hidden = state === "ready";
    status.textContent = copy[state] || "";
    list.hidden = note.hidden = state !== "ready";
    if (state !== "ready") return;
    list.setAttribute("aria-label",copy.list);
    const weekday = new Intl.DateTimeFormat(locale,{timeZone:zone,weekday:"short"});
    const dateLabel = new Intl.DateTimeFormat(locale,{timeZone:zone,day:"2-digit",month:"2-digit"});
    const rainLabel = new Intl.NumberFormat(locale,{maximumFractionDigits:1});
    list.replaceChildren(...daily.map(day => {
      const today = day.key === dayKey(new Date());
      const item = element("li","pepe-day" + (today ? " is-today" : ""));
      const name = element("span","pepe-day-name",today ? copy.today : weekday.format(day.date));
      const date = element("time","",dateLabel.format(day.date));
      date.dateTime = day.key;
      const entries = Object.entries(Object.keys(day.symbols).length ? day.symbols : day.nightSymbols);
      const symbol = entries.sort((a,b) => b[1]-a[1])[0]?.[0] || "cloud";
      const image = document.createElementNS("http://www.w3.org/2000/svg","svg");
      for (const [key,val] of Object.entries({class:"pepe-conditions",viewBox:"0 0 32 32",role:"img","aria-label":copy[symbol],fill:"none",stroke:"currentColor","stroke-width":"1.75","stroke-linecap":"round","stroke-linejoin":"round"})) image.setAttribute(key,val);
      image.innerHTML = drawing[symbol];
      const temps = element("div","pepe-temps");
      const hi = element("strong","",Math.round(day.high) + "°");
      const lo = element("span","",Math.round(day.low) + "°");
      temps.title = copy.max + " " + hi.textContent + "C · " + copy.min + " " + lo.textContent + "C";
      temps.append(hi,lo);
      const rain = element("span","pepe-rain",rainLabel.format(day.rain) + " mm");
      rain.title = copy.rainTotal + ": " + rain.textContent;
      item.append(name,date,image,temps,rain);
      return item;
    }));
  }
  async function load() {
    state = "loading";
    draw();
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(),12000);
    try {
      const response = await fetch(endpoint,{credentials:"omit",referrerPolicy:"no-referrer",signal:abort.signal});
      if (!response.ok) throw new Error("Forecast unavailable");
      daily = aggregate(await response.json());
      state = daily.length >= 2 ? "ready" : "failed";
    } catch { state = "failed"; }
    finally { clearTimeout(timer); draw(); }
  }
  draw();
  new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  if (!("IntersectionObserver" in window)) { load(); return; }
  const intersection = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    intersection.disconnect();
    load();
  },{rootMargin:"180px"});
  intersection.observe(panel);
})();
