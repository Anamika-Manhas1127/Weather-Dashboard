/* ==========================================================================
   Aetheris Weather Dashboard — Core Logic, API Integration & Canvas Engine
   Powered by Open-Meteo Forecast API & Open-Meteo Geocoding API
   ========================================================================== */

(() => {
  "use strict";

  /* ---------------- Constants & State ---------------- */

  const GEOCODING_API = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_API = "https://api.open-meteo.com/v1/forecast";
  const REVERSE_GEO_API = "https://api.bigdatacloud.net/data/reverse-geocode-client";

  const DEFAULT_CITIES = [
    { name: "Tokyo", region: "Tokyo, Japan", latitude: 35.6895, longitude: 139.6917 },
    { name: "London", region: "England, United Kingdom", latitude: 51.5085, longitude: -0.1257 },
    { name: "New York", region: "New York, United States", latitude: 40.7143, longitude: -74.006 },
    { name: "Paris", region: "Île-de-France, France", latitude: 48.8534, longitude: 2.3488 },
    { name: "Reykjavik", region: "Capital Region, Iceland", latitude: 64.1355, longitude: -21.8954 },
    { name: "Sydney", region: "New South Wales, Australia", latitude: -33.8679, longitude: 151.2073 },
  ];

  const STORAGE_KEYS = {
    unit: "aetheris_unit",
    recentCities: "aetheris_recent_cities",
    lastCity: "aetheris_last_city",
  };

  const state = {
    unit: loadStoredUnit(),
    currentLocation: null,
    weatherData: null,
    selectedDayIndex: 0,
    hourlySlice: [],
    recentCities: loadRecentCities(),
    suggestions: [],
    activeSuggestionIdx: -1,
    lastFailedAction: null,
    clockTimer: null,
    svgUid: 0,
  };

  /* ---------------- DOM References ---------------- */

  const dom = {
    body: document.body,
    topLoader: document.getElementById("topLoader"),
    loadingOverlay: document.getElementById("loadingOverlay"),
    loadingText: document.getElementById("loadingText"),

    searchWrapper: document.getElementById("searchWrapper"),
    searchForm: document.getElementById("searchForm"),
    cityInput: document.getElementById("cityInput"),
    suggestionsList: document.getElementById("suggestionsList"),

    locateBtn: document.getElementById("locateBtn"),
    unitCelsius: document.getElementById("unitCelsius"),
    unitFahrenheit: document.getElementById("unitFahrenheit"),
    quickCities: document.getElementById("quickCities"),

    statusBanner: document.getElementById("statusBanner"),
    statusTitle: document.getElementById("statusTitle"),
    statusMessage: document.getElementById("statusMessage"),
    retryBtn: document.getElementById("retryBtn"),
    dismissBannerBtn: document.getElementById("dismissBannerBtn"),

    cityName: document.getElementById("cityName"),
    cityRegion: document.getElementById("cityRegion"),
    liveStatusBadge: document.getElementById("liveStatusBadge"),
    localTime: document.getElementById("localTime"),
    localDate: document.getElementById("localDate"),
    heroIllustration: document.getElementById("heroIllustration"),
    currentTemp: document.getElementById("currentTemp"),
    currentTempUnit: document.getElementById("currentTempUnit"),
    conditionText: document.getElementById("conditionText"),
    todayHigh: document.getElementById("todayHigh"),
    todayLow: document.getElementById("todayLow"),
    feelsLikeInline: document.getElementById("feelsLikeInline"),
    insightCopy: document.getElementById("insightCopy"),

    coordsDisplay: document.getElementById("coordsDisplay"),
    metricFeelsLike: document.getElementById("metricFeelsLike"),
    metricFeelsNote: document.getElementById("metricFeelsNote"),
    metricHumidity: document.getElementById("metricHumidity"),
    humidityBar: document.getElementById("humidityBar"),
    metricHumidityNote: document.getElementById("metricHumidityNote"),
    metricWind: document.getElementById("metricWind"),
    windArrow: document.getElementById("windArrow"),
    windDetail: document.getElementById("windDetail"),
    metricPrecip: document.getElementById("metricPrecip"),
    metricPrecipNote: document.getElementById("metricPrecipNote"),
    metricPressure: document.getElementById("metricPressure"),
    metricPressureNote: document.getElementById("metricPressureNote"),
    metricUv: document.getElementById("metricUv"),
    metricClouds: document.getElementById("metricClouds"),

    daylightDuration: document.getElementById("daylightDuration"),
    solarProgressPath: document.getElementById("solarProgressPath"),
    sunMarkerGroup: document.getElementById("sunMarkerGroup"),
    sunriseTime: document.getElementById("sunriseTime"),
    sunsetTime: document.getElementById("sunsetTime"),
    solarStatus: document.getElementById("solarStatus"),

    hourlyChartWrap: document.getElementById("hourlyChartWrap"),
    hourlyChart: document.getElementById("hourlyChart"),
    chartTooltip: document.getElementById("chartTooltip"),
    hourlyList: document.getElementById("hourlyList"),

    dailyList: document.getElementById("dailyList"),
    weeklyRangeLabel: document.getElementById("weeklyRangeLabel"),
    detailDayName: document.getElementById("detailDayName"),
    detailPrecipSum: document.getElementById("detailPrecipSum"),
    detailMaxWind: document.getElementById("detailMaxWind"),
    detailUvMax: document.getElementById("detailUvMax"),

    lastUpdated: document.getElementById("lastUpdated"),
    lightningFlash: document.getElementById("lightningFlash"),
    weatherCanvas: document.getElementById("weatherCanvas"),
  };

  /* ---------------- WMO Weather Code Mapping ---------------- */

  /**
   * Maps Open-Meteo WMO weather interpretation codes (0–99) to readable
   * descriptions, icon archetypes, and animated background themes.
   */
  function interpretWeatherCode(code, isDay = 1) {
    const day = Boolean(isDay);
    const map = {
      0: { label: day ? "Clear Sky" : "Clear Night", icon: "clear", theme: day ? "clear-day" : "clear-night" },
      1: { label: "Mainly Clear", icon: "partly-cloudy", theme: day ? "clear-day" : "clear-night" },
      2: { label: "Partly Cloudy", icon: "partly-cloudy", theme: day ? "cloudy-day" : "cloudy-night" },
      3: { label: "Overcast", icon: "cloudy", theme: day ? "cloudy-day" : "cloudy-night" },
      45: { label: "Foggy", icon: "fog", theme: "fog" },
      48: { label: "Rime Fog", icon: "fog", theme: "fog" },
      51: { label: "Light Drizzle", icon: "drizzle", theme: "rain" },
      53: { label: "Moderate Drizzle", icon: "drizzle", theme: "rain" },
      55: { label: "Dense Drizzle", icon: "rain", theme: "rain" },
      56: { label: "Freezing Drizzle", icon: "sleet", theme: "rain" },
      57: { label: "Heavy Freezing Drizzle", icon: "sleet", theme: "rain" },
      61: { label: "Light Rain", icon: "rain", theme: "rain" },
      63: { label: "Moderate Rain", icon: "rain", theme: "rain" },
      65: { label: "Heavy Rain", icon: "heavy-rain", theme: "rain" },
      66: { label: "Freezing Rain", icon: "sleet", theme: "rain" },
      67: { label: "Heavy Freezing Rain", icon: "sleet", theme: "rain" },
      71: { label: "Light Snowfall", icon: "snow", theme: "snow" },
      73: { label: "Moderate Snowfall", icon: "snow", theme: "snow" },
      75: { label: "Heavy Snowfall", icon: "snow", theme: "snow" },
      77: { label: "Snow Grains", icon: "snow", theme: "snow" },
      80: { label: "Light Rain Showers", icon: "showers", theme: "rain" },
      81: { label: "Moderate Showers", icon: "showers", theme: "rain" },
      82: { label: "Violent Showers", icon: "heavy-rain", theme: "rain" },
      85: { label: "Light Snow Showers", icon: "snow", theme: "snow" },
      86: { label: "Heavy Snow Showers", icon: "snow", theme: "snow" },
      95: { label: "Thunderstorm", icon: "thunder", theme: "thunderstorm" },
      96: { label: "Thunderstorm & Hail", icon: "thunder", theme: "thunderstorm" },
      99: { label: "Severe Thunderstorm", icon: "thunder", theme: "thunderstorm" },
    };

    return (
      map[code] || {
        label: "Variable Conditions",
        icon: "partly-cloudy",
        theme: day ? "cloudy-day" : "cloudy-night",
      }
    );
  }

  /* ---------------- Custom SVG Weather Illustrations ---------------- */

  function getWeatherSvg(iconType, isDay = 1) {
    const uid = ++state.svgUid;
    const sunId = `sun_${uid}`;
    const cloudId = `cld_${uid}`;
    const moonId = `moon_${uid}`;

    const defsSun = `
      <linearGradient id="${sunId}" x1="12" y1="10" x2="52" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FEF08A"/>
        <stop offset="55%" stop-color="#FACC15"/>
        <stop offset="100%" stop-color="#F97316"/>
      </linearGradient>`;

    const defsCloud = `
      <linearGradient id="${cloudId}" x1="16" y1="22" x2="48" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="100%" stop-color="#CBD5E1"/>
      </linearGradient>`;

    const defsMoon = `
      <linearGradient id="${moonId}" x1="18" y1="12" x2="48" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F8FAFC"/>
        <stop offset="100%" stop-color="#93C5FD"/>
      </linearGradient>`;

    const cloudShape = `
      <path d="M19 46h26a9 9 0 0 0 1.4-17.9A12.5 12.5 0 0 0 22.3 25 10.5 10.5 0 0 0 19 46Z" fill="url(#${cloudId})"/>`;

    switch (iconType) {
      case "clear":
        if (isDay) {
          return `
            <svg viewBox="0 0 64 64" fill="none">
              <defs>${defsSun}</defs>
              <circle cx="32" cy="32" r="14" fill="url(#${sunId})"/>
              <g stroke="#FDE047" stroke-width="2.6" stroke-linecap="round" opacity="0.9">
                <path d="M32 7v6M32 51v6M7 32h6M51 32h6M14.3 14.3l4.2 4.2M45.5 45.5l4.2 4.2M49.7 14.3l-4.2 4.2M18.5 45.5l-4.2 4.2"/>
              </g>
            </svg>`;
        }
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsMoon}</defs>
            <path d="M40.5 44.5A16.5 16.5 0 0 1 24 16.2a16.5 16.5 0 1 0 23.8 23.8 16.4 16.4 0 0 1-7.3 4.5Z" fill="url(#${moonId})"/>
            <circle cx="47" cy="18" r="2" fill="#E0E7FF"/>
            <circle cx="52" cy="27" r="1.3" fill="#C7D2FE"/>
          </svg>`;

      case "partly-cloudy":
        if (isDay) {
          return `
            <svg viewBox="0 0 64 64" fill="none">
              <defs>${defsSun}${defsCloud}</defs>
              <circle cx="24" cy="24" r="10.5" fill="url(#${sunId})"/>
              <g stroke="#FDE047" stroke-width="2.2" stroke-linecap="round" opacity="0.85">
                <path d="M24 8v3.5M10 24h3.5M14.2 14.2l2.5 2.5M33.8 14.2l-2.5 2.5"/>
              </g>
              ${cloudShape}
            </svg>`;
        }
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsMoon}${defsCloud}</defs>
            <path d="M27.5 31A10 10 0 0 1 18 14.5a10.2 10.2 0 1 0 14 14 9.8 9.8 0 0 1-4.5 2.5Z" fill="url(#${moonId})"/>
            ${cloudShape}
          </svg>`;

      case "cloudy":
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            <path d="M27 36h22a7.5 7.5 0 0 0 1.2-14.9A10.2 10.2 0 0 0 30.6 18a8.8 8.8 0 0 0-3.6 18Z" fill="rgba(203,213,225,0.58)"/>
            ${cloudShape}
          </svg>`;

      case "fog":
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            <path d="M18 35h27a8 8 0 0 0 1.2-15.9A11 11 0 0 0 24.4 17a9.5 9.5 0 0 0-6.4 18Z" fill="url(#${cloudId})"/>
            <g stroke="#E2E8F0" stroke-width="3" stroke-linecap="round" opacity="0.82">
              <path d="M14 42h36"/>
              <path d="M19 48.5h28"/>
              <path d="M16 55h22" opacity="0.65"/>
            </g>
          </svg>`;

      case "drizzle":
      case "rain":
      case "showers":
      case "heavy-rain": {
        const drops =
          iconType === "heavy-rain"
            ? `<path d="M21 49l-3 8M29 49l-3 9M37 49l-3 8M44 49l-3 9" stroke="#38BDF8" stroke-width="2.8" stroke-linecap="round"/>`
            : `<path d="M23 49l-2.5 7M32 49l-2.5 7M41 49l-2.5 7" stroke="#60A5FA" stroke-width="2.6" stroke-linecap="round"/>`;
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            ${cloudShape}
            ${drops}
          </svg>`;
      }

      case "sleet":
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            ${cloudShape}
            <path d="M23 49l-2 6M39 49l-2 6" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="31" cy="52.5" r="2.3" fill="#F8FAFC"/>
          </svg>`;

      case "snow":
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            ${cloudShape}
            <g fill="#F8FAFC">
              <circle cx="22" cy="51" r="2.4"/>
              <circle cx="32" cy="54" r="2.6"/>
              <circle cx="42" cy="51" r="2.4"/>
              <circle cx="27" cy="58" r="1.7" opacity="0.8"/>
              <circle cx="37" cy="58" r="1.7" opacity="0.8"/>
            </g>
          </svg>`;

      case "thunder":
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            ${cloudShape}
            <path d="M34 42l-6 9h5.5l-2.5 9 9.5-11.5H35l3-6.5Z" fill="#FACC15" stroke="#F59E0B" stroke-width="0.8" stroke-linejoin="round"/>
          </svg>`;

      default:
        return `
          <svg viewBox="0 0 64 64" fill="none">
            <defs>${defsCloud}</defs>
            ${cloudShape}
          </svg>`;
    }
  }

  /* ---------------- Utility Helpers ---------------- */

  function loadStoredUnit() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.unit);
      return saved === "F" ? "F" : "C";
    } catch {
      return "C";
    }
  }

  function loadRecentCities() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.recentCities);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_CITIES;
    } catch {
      return DEFAULT_CITIES;
    }
  }

  function saveRecentCity(loc) {
    const normalized = {
      name: loc.name,
      region: loc.region || "",
      latitude: Number(loc.latitude.toFixed(4)),
      longitude: Number(loc.longitude.toFixed(4)),
    };
    const filtered = state.recentCities.filter(
      (c) =>
        !(
          Math.abs(c.latitude - normalized.latitude) < 0.05 &&
          Math.abs(c.longitude - normalized.longitude) < 0.05
        )
    );
    state.recentCities = [normalized, ...filtered].slice(0, 7);
    try {
      localStorage.setItem(STORAGE_KEYS.recentCities, JSON.stringify(state.recentCities));
      localStorage.setItem(STORAGE_KEYS.lastCity, JSON.stringify(normalized));
    } catch {
      /* ignore storage quota issues */
    }
    renderQuickCities();
  }

  function formatTemp(celsiusValue, includeUnit = false) {
    if (celsiusValue === null || celsiusValue === undefined || Number.isNaN(celsiusValue)) {
      return "--";
    }
    const val = state.unit === "F" ? (celsiusValue * 9) / 5 + 32 : celsiusValue;
    const rounded = Math.round(val);
    return includeUnit ? `${rounded}°${state.unit}` : `${rounded}°`;
  }

  function convertTempNumber(celsiusValue) {
    return state.unit === "F" ? (celsiusValue * 9) / 5 + 32 : celsiusValue;
  }

  function formatWind(kmhValue) {
    if (kmhValue === null || kmhValue === undefined || Number.isNaN(kmhValue)) return "--";
    if (state.unit === "F") {
      return `${Math.round(kmhValue * 0.621371)} mph`;
    }
    return `${Math.round(kmhValue)} km/h`;
  }

  function compassDirection(degrees) {
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const idx = Math.round(((degrees % 360) / 45)) % 8;
    return dirs[idx];
  }

  function parseIsoWallClock(isoStr) {
    // Expected format from Open-Meteo with timezone=auto: "YYYY-MM-DDTHH:MM"
    const [datePart, timePart = "00:00"] = String(isoStr).split("T");
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute] = timePart.split(":").map(Number);
    return { year, month, day, hour, minute, timePart, datePart };
  }

  function formatHourLabel(isoStr, isNow = false) {
    if (isNow) return "Now";
    const { hour } = parseIsoWallClock(isoStr);
    const suffix = hour >= 12 ? "PM" : "AM";
    const h12 = hour % 12 || 12;
    return `${h12} ${suffix}`;
  }

  function formatTime12h(isoStr) {
    const { hour, minute } = parseIsoWallClock(isoStr);
    const suffix = hour >= 12 ? "PM" : "AM";
    const h12 = hour % 12 || 12;
    return `${h12}:${String(minute).padStart(2, "0")} ${suffix}`;
  }

  function formatDayName(dateStr, index) {
    if (index === 0) return { primary: "Today", sub: formatShortDate(dateStr) };
    if (index === 1) return { primary: "Tomorrow", sub: formatShortDate(dateStr) };
    const [y, m, d] = dateStr.split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const weekday = utcDate.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    return { primary: weekday, sub: formatShortDate(dateStr) };
  }

  function formatShortDate(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    return utcDate.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }

  function setLoading(isLoading, message = "Syncing atmospheric telemetry…") {
    dom.topLoader.classList.toggle("active", isLoading);
    dom.loadingOverlay.hidden = !isLoading;
    dom.loadingText.textContent = message;
  }

  function showError(title, message, retryAction = null) {
    dom.statusTitle.textContent = title;
    dom.statusMessage.textContent = message;
    dom.statusBanner.hidden = false;
    state.lastFailedAction = retryAction;
    dom.retryBtn.hidden = !retryAction;
  }

  function hideError() {
    dom.statusBanner.hidden = true;
    state.lastFailedAction = null;
  }

  /* ---------------- API Calls (async/await + fetch) ---------------- */

  async function searchCities(query) {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const url = `${GEOCODING_API}?name=${encodeURIComponent(trimmed)}&count=6&language=en&format=json`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Geocoding service responded with status ${response.status}`);
    }
    const data = await response.json();
    if (!data.results || !Array.isArray(data.results)) {
      return [];
    }

    return data.results.map((item) => {
      const regionParts = [item.admin1, item.country].filter(Boolean);
      return {
        name: item.name,
        region: regionParts.join(", "),
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: item.timezone,
      };
    });
  }

  async function fetchWeatherForecast(lat, lon) {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: [
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "is_day",
        "precipitation",
        "weather_code",
        "cloud_cover",
        "pressure_msl",
        "wind_speed_10m",
        "wind_direction_10m",
        "wind_gusts_10m",
      ].join(","),
      hourly: [
        "temperature_2m",
        "precipitation_probability",
        "weather_code",
        "is_day",
      ].join(","),
      daily: [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "sunrise",
        "sunset",
        "precipitation_sum",
        "precipitation_probability_max",
        "wind_speed_10m_max",
        "uv_index_max",
      ].join(","),
      timezone: "auto",
      forecast_days: "5",
    });

    const url = `${FORECAST_API}?${params.toString()}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Forecast API responded with status ${response.status}`);
    }
    const data = await response.json();
    if (!data || !data.current || !data.hourly || !data.daily) {
      throw new Error("Forecast API returned an incomplete payload.");
    }
    return data;
  }

  async function reverseGeocode(lat, lon) {
    try {
      const url = `${REVERSE_GEO_API}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const city = data.city || data.locality || data.principalSubdivision;
      const region = [data.principalSubdivision, data.countryName]
        .filter((v, i, arr) => v && v !== city && arr.indexOf(v) === i)
        .join(", ");
      if (!city) return null;
      return { name: city, region: region || data.countryName || "Current Coordinates" };
    } catch {
      return null;
    }
  }

  /* ---------------- City & Geolocation Flows ---------------- */

  async function loadWeatherForLocation(location, badgeText = "Live Telemetry") {
    hideError();
    setLoading(true, `Fetching weather for ${location.name}…`);

    try {
      const forecast = await fetchWeatherForecast(location.latitude, location.longitude);
      state.currentLocation = location;
      state.weatherData = forecast;
      state.selectedDayIndex = 0;

      saveRecentCity(location);
      dom.liveStatusBadge.textContent = badgeText;
      renderAll();
    } catch (err) {
      console.error("Weather fetch error:", err);
      showError(
        "Forecast Unavailable",
        `Could not retrieve live weather for "${location.name}". Please check your internet connection and try again.`,
        () => loadWeatherForLocation(location, badgeText)
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCitySearch(query) {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      showError("Enter a city name", "Type a city, region, or town name to check its forecast.");
      return;
    }

    hideError();
    closeSuggestions();
    setLoading(true, `Locating "${cleanQuery}"…`);

    try {
      const matches = await searchCities(cleanQuery);
      if (!matches.length) {
        setLoading(false);
        showError(
          "City Not Found",
          `No location matched "${cleanQuery}". Try checking the spelling or including a country name.`
        );
        return;
      }

      const bestMatch = matches[0];
      await loadWeatherForLocation(bestMatch, "Live Telemetry");
    } catch (err) {
      console.error("Search error:", err);
      setLoading(false);
      showError(
        "Search Failed",
        "Unable to reach the Open-Meteo Geocoding service right now.",
        () => handleCitySearch(cleanQuery)
      );
    }
  }

  function handleGeolocation() {
    if (!navigator.geolocation) {
      showError(
        "Geolocation Unsupported",
        "Your browser does not support location access. Please search for a city manually."
      );
      return;
    }

    hideError();
    dom.locateBtn.classList.add("is-locating");
    setLoading(true, "Requesting browser location permission…");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        dom.locateBtn.classList.remove("is-locating");
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;

        const resolved = await reverseGeocode(lat, lon);
        const loc = {
          name: resolved ? resolved.name : "Current Location",
          region: resolved
            ? resolved.region
            : `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
          latitude: lat,
          longitude: lon,
        };

        await loadWeatherForLocation(loc, "GPS Location");
      },
      (err) => {
        dom.locateBtn.classList.remove("is-locating");
        setLoading(false);

        let msg = "Unable to detect your location.";
        if (err.code === err.PERMISSION_DENIED) {
          msg = "Location permission was denied. Allow location access in your browser or search by city name.";
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = "Position information is unavailable right now.";
        } else if (err.code === err.TIMEOUT) {
          msg = "Location request timed out. Please try again.";
        }
        showError("Location Access Issue", msg, handleGeolocation);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  /* ---------------- Rendering Pipeline ---------------- */

  function renderAll() {
    if (!state.weatherData || !state.currentLocation) return;

    renderThemeAndHero();
    renderMetrics();
    renderSolarCycle();
    renderHourlyForecast();
    renderDailyForecast();
    startLocalClock();

    dom.lastUpdated.textContent = `Updated ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  }

  function renderThemeAndHero() {
    const { current, daily } = state.weatherData;
    const loc = state.currentLocation;
    const info = interpretWeatherCode(current.weather_code, current.is_day);

    // Update animated atmospheric theme
    dom.body.setAttribute("data-theme", info.theme);
    weatherCanvasEngine.setWeather(info.theme);

    dom.cityName.textContent = loc.name;
    dom.cityRegion.textContent = loc.region || `${loc.latitude.toFixed(2)}°, ${loc.longitude.toFixed(2)}°`;

    dom.heroIllustration.innerHTML = getWeatherSvg(info.icon, current.is_day);
    dom.currentTemp.textContent = Math.round(convertTempNumber(current.temperature_2m));
    dom.currentTempUnit.textContent = `°${state.unit}`;
    dom.conditionText.textContent = info.label;

    dom.todayHigh.textContent = formatTemp(daily.temperature_2m_max[0]);
    dom.todayLow.textContent = formatTemp(daily.temperature_2m_min[0]);
    dom.feelsLikeInline.textContent = formatTemp(current.apparent_temperature);

    dom.insightCopy.textContent = buildAtmosphereInsight(current, daily, info);
  }

  function buildAtmosphereInsight(current, daily, info) {
    const precipChance = daily.precipitation_probability_max[0] ?? 0;
    const wind = formatWind(current.wind_speed_10m);
    const high = formatTemp(daily.temperature_2m_max[0], true);
    const low = formatTemp(daily.temperature_2m_min[0], true);

    if (info.theme === "thunderstorm") {
      return `Storm activity in the area with winds near ${wind}. Peak precipitation risk reaches ${precipChance}% today.`;
    }
    if (info.theme === "rain") {
      return `${info.label} expected with up to ${precipChance}% chance of precipitation. Temperatures range between ${low} and ${high}.`;
    }
    if (info.theme === "snow") {
      return `Wintry conditions with ${info.label.toLowerCase()}. High near ${high} and winds at ${wind}.`;
    }
    if (current.apparent_temperature - current.temperature_2m >= 3) {
      return `Humidity at ${current.relative_humidity_2m}% makes it feel warmer than the ambient air. Today peaks at ${high}.`;
    }
    if (current.temperature_2m - current.apparent_temperature >= 3) {
      return `Breezy conditions at ${wind} create a cooler wind-chill factor. Expect a high of ${high} and low of ${low}.`;
    }
    return `${info.label} with steady winds around ${wind} and ${precipChance}% precipitation probability today.`;
  }

  function formatCoordinates(lat, lon) {
    const latHem = lat >= 0 ? "N" : "S";
    const lonHem = lon >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(2)}°${latHem}, ${Math.abs(lon).toFixed(2)}°${lonHem}`;
  }

  function renderMetrics() {
    const { current, daily } = state.weatherData;

    dom.coordsDisplay.textContent = formatCoordinates(
      state.weatherData.latitude,
      state.weatherData.longitude
    );

    dom.metricFeelsLike.textContent = formatTemp(current.apparent_temperature, true);
    const diff = current.apparent_temperature - current.temperature_2m;
    dom.metricFeelsNote.textContent =
      Math.abs(diff) < 1.5
        ? "Matches ambient air temp"
        : diff > 0
          ? "Feels warmer due to humidity"
          : "Cooler due to wind chill";

    const humidity = Math.round(current.relative_humidity_2m);
    dom.metricHumidity.textContent = `${humidity}%`;
    dom.humidityBar.style.width = `${Math.min(100, Math.max(0, humidity))}%`;
    dom.metricHumidityNote.textContent =
      humidity < 35 ? "Dry air mass" : humidity <= 65 ? "Comfortable moisture" : "Humid atmosphere";

    dom.metricWind.textContent = formatWind(current.wind_speed_10m);
    const dir = compassDirection(current.wind_direction_10m);
    dom.windArrow.style.transform = `rotate(${Math.round(current.wind_direction_10m)}deg)`;
    dom.windDetail.textContent = `${dir} • Gusts ${formatWind(current.wind_gusts_10m)}`;

    const precip = Number(current.precipitation ?? 0);
    dom.metricPrecip.textContent = `${precip.toFixed(1)} mm`;
    const todayMaxProb = daily.precipitation_probability_max[0] ?? 0;
    dom.metricPrecipNote.textContent = `Today max probability: ${todayMaxProb}%`;

    const pressure = Math.round(current.pressure_msl ?? 1013);
    dom.metricPressure.textContent = `${pressure} hPa`;
    dom.metricPressureNote.textContent =
      pressure > 1020 ? "High-pressure ridge" : pressure < 1005 ? "Low-pressure trough" : "Steady barometric pressure";

    const uvToday = daily.uv_index_max[0] ?? 0;
    const uvLabel =
      uvToday >= 8 ? "Very High" : uvToday >= 6 ? "High" : uvToday >= 3 ? "Moderate" : "Low";
    dom.metricUv.textContent = `${uvToday.toFixed(1)} (${uvLabel})`;
    dom.metricClouds.textContent = `Cloud cover: ${Math.round(current.cloud_cover ?? 0)}%`;
  }

  function renderSolarCycle() {
    const { current, daily } = state.weatherData;
    const sunriseIso = daily.sunrise[0];
    const sunsetIso = daily.sunset[0];

    dom.sunriseTime.textContent = formatTime12h(sunriseIso);
    dom.sunsetTime.textContent = formatTime12h(sunsetIso);

    const sr = parseIsoWallClock(sunriseIso);
    const ss = parseIsoWallClock(sunsetIso);
    const now = parseIsoWallClock(current.time);

    const srMin = sr.hour * 60 + sr.minute;
    const ssMin = ss.hour * 60 + ss.minute;
    const nowMin = now.hour * 60 + now.minute;

    const spanMin = Math.max(1, ssMin - srMin);
    const durH = Math.floor(spanMin / 60);
    const durM = spanMin % 60;
    dom.daylightDuration.textContent = `${durH}h ${durM}m daylight`;

    const rawRatio = (nowMin - srMin) / spanMin;
    const clamped = Math.min(1, Math.max(0, rawRatio));

    if (rawRatio < 0) {
      dom.solarStatus.textContent = "Before Sunrise";
    } else if (rawRatio > 1) {
      dom.solarStatus.textContent = "After Sunset";
    } else {
      dom.solarStatus.textContent = `${Math.round(clamped * 100)}% Elapsed`;
    }

    // Position the sun orb along the ellipse: M 32 115 A 128 96 0 0 1 288 115
    const angle = Math.PI * (1 - clamped);
    const sunX = 160 + 128 * Math.cos(angle);
    const sunY = 115 - 96 * Math.sin(angle);
    dom.sunMarkerGroup.setAttribute("transform", `translate(${sunX.toFixed(1)}, ${sunY.toFixed(1)})`);
    dom.sunMarkerGroup.style.opacity = rawRatio < 0 || rawRatio > 1 ? "0.45" : "1";

    const pathLen = dom.solarProgressPath.getTotalLength();
    dom.solarProgressPath.style.strokeDasharray = `${pathLen}`;
    dom.solarProgressPath.style.strokeDashoffset = `${pathLen * (1 - clamped)}`;
  }

  function renderHourlyForecast() {
    const { current, hourly } = state.weatherData;
    const currentHourPrefix = current.time.slice(0, 13); // "YYYY-MM-DDTHH"

    let startIdx = hourly.time.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
    if (startIdx < 0) startIdx = 0;

    const slice = [];
    for (let i = startIdx; i < Math.min(startIdx + 24, hourly.time.length); i++) {
      slice.push({
        time: hourly.time[i],
        tempC: hourly.temperature_2m[i],
        precipProb: hourly.precipitation_probability[i] ?? 0,
        code: hourly.weather_code[i],
        isDay: hourly.is_day ? hourly.is_day[i] : 1,
        isNow: i === startIdx,
      });
    }

    state.hourlySlice = slice;
    renderHourlyChart(slice);

    dom.hourlyList.innerHTML = slice
      .map((item) => {
        const info = interpretWeatherCode(item.code, item.isDay);
        const precipDisplay = item.precipProb > 0 ? `${item.precipProb}% rain` : "—";
        return `
          <div class="hour-pill ${item.isNow ? "is-now" : ""}" role="listitem">
            <span class="hour-time">${formatHourLabel(item.time, item.isNow)}</span>
            <div class="hour-icon" aria-hidden="true">${getWeatherSvg(info.icon, item.isDay)}</div>
            <span class="hour-temp">${formatTemp(item.tempC)}</span>
            <span class="hour-precip">${precipDisplay}</span>
          </div>`;
      })
      .join("");
  }

  function renderHourlyChart(slice) {
    if (!slice.length) return;
    const svg = dom.hourlyChart;
    const W = 840;
    const H = 175;
    const padL = 24;
    const padR = 24;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const temps = slice.map((d) => convertTempNumber(d.tempC));
    const minT = Math.min(...temps);
    const maxT = Math.max(...temps);
    const spanT = Math.max(2, maxT - minT);

    const points = slice.map((d, idx) => {
      const x = padL + (idx / Math.max(1, slice.length - 1)) * plotW;
      const tVal = convertTempNumber(d.tempC);
      const y = padT + (1 - (tVal - minT) / spanT) * (plotH - 18);
      return { x, y, tVal, item: d };
    });

    // Smooth cubic Bezier path
    const linePath = buildSmoothPath(points);
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${H - padB} L ${points[0].x.toFixed(1)} ${H - padB} Z`;

    const gradId = `chartGrad_${++state.svgUid}`;
    const strokeId = `chartStroke_${state.svgUid}`;

    const rainBars = points
      .map((pt) => {
        const barH = (pt.item.precipProb / 100) * 38;
        if (barH <= 1) return "";
        return `<rect x="${(pt.x - 5).toFixed(1)}" y="${(H - padB - barH).toFixed(1)}" width="10" height="${barH.toFixed(1)}" rx="3" fill="rgba(56,189,248,0.34)"/>`;
      })
      .join("");

    const labels = points
      .map((pt, idx) => {
        if (idx % 3 !== 0 && idx !== points.length - 1) return "";
        const timeStr = formatHourLabel(pt.item.time, pt.item.isNow);
        return `
          <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.5" fill="#FEF08A" stroke="rgba(15,23,42,0.8)" stroke-width="1.5"/>
          <text x="${pt.x.toFixed(1)}" y="${(pt.y - 10).toFixed(1)}" text-anchor="middle" fill="#F8FAFC" font-size="11.5" font-weight="700">${Math.round(pt.tVal)}°</text>
          <text x="${pt.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="rgba(226,232,240,0.68)" font-size="10.5">${timeStr}</text>
        `;
      })
      .join("");

    svg.innerHTML = `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FACC15" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#38BDF8" stop-opacity="0.02"/>
        </linearGradient>
        <linearGradient id="${strokeId}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#FDE047"/>
          <stop offset="50%" stop-color="#FB923C"/>
          <stop offset="100%" stop-color="#38BDF8"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
      ${rainBars}
      <path d="${areaPath}" fill="url(#${gradId})"/>
      <path d="${linePath}" fill="none" stroke="url(#${strokeId})" stroke-width="2.8" stroke-linecap="round"/>
      <line id="chartCrosshair" x1="0" y1="${padT - 8}" x2="0" y2="${H - padB}" stroke="rgba(255,255,255,0.35)" stroke-dasharray="3 3" visibility="hidden"/>
      <circle id="chartHoverDot" cx="0" cy="0" r="5.5" fill="#FFFFFF" stroke="#F59E0B" stroke-width="2.5" visibility="hidden"/>
      ${labels}
    `;

    svg._chartPoints = points;
  }

  function buildSmoothPath(points) {
    if (points.length < 2) return "";
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i === 0 ? i : i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function renderDailyForecast() {
    const { daily } = state.weatherData;
    const count = Math.min(5, daily.time.length);
    const weekMin = Math.min(...daily.temperature_2m_min.slice(0, count));
    const weekMax = Math.max(...daily.temperature_2m_max.slice(0, count));
    const totalSpan = Math.max(1, weekMax - weekMin);

    dom.weeklyRangeLabel.textContent = `Span: ${formatTemp(weekMin)} to ${formatTemp(weekMax)}`;

    dom.dailyList.innerHTML = Array.from({ length: count }, (_, idx) => {
      const dateStr = daily.time[idx];
      const { primary, sub } = formatDayName(dateStr, idx);
      const code = daily.weather_code[idx];
      const info = interpretWeatherCode(code, 1);
      const minC = daily.temperature_2m_min[idx];
      const maxC = daily.temperature_2m_max[idx];
      const precipProb = daily.precipitation_probability_max[idx] ?? 0;

      const leftPct = ((minC - weekMin) / totalSpan) * 100;
      const widthPct = Math.max(10, ((maxC - minC) / totalSpan) * 100);

      return `
        <button
          type="button"
          class="day-row ${idx === state.selectedDayIndex ? "selected" : ""}"
          data-day-idx="${idx}"
          role="listitem"
          aria-pressed="${idx === state.selectedDayIndex}"
        >
          <div class="day-name-group">
            <span class="day-label">${primary}</span>
            <span class="day-date-sub">${sub}</span>
          </div>
          <div class="day-icon" aria-hidden="true">${getWeatherSvg(info.icon, 1)}</div>
          <div class="day-condition-wrap">
            <span class="day-condition-text">${info.label}</span>
            <span class="day-precip-prob">${precipProb > 0 ? `${precipProb}% rain chance` : "Dry outlook"}</span>
          </div>
          <div class="day-temp-range">
            <span class="temp-min">${formatTemp(minC)}</span>
            <div class="range-track" aria-hidden="true">
              <div class="range-fill" style="left: ${leftPct.toFixed(1)}%; width: ${Math.min(100 - leftPct, widthPct).toFixed(1)}%;"></div>
            </div>
            <span class="temp-max">${formatTemp(maxC)}</span>
          </div>
        </button>`;
    }).join("");

    renderSelectedDayDetails();
  }

  function renderSelectedDayDetails() {
    const { daily } = state.weatherData;
    const i = state.selectedDayIndex;
    const { primary, sub } = formatDayName(daily.time[i], i);

    dom.detailDayName.textContent = `${primary}, ${sub}`;
    dom.detailPrecipSum.textContent = `${Number(daily.precipitation_sum[i] ?? 0).toFixed(1)} mm`;
    dom.detailMaxWind.textContent = formatWind(daily.wind_speed_10m_max[i] ?? 0);
    dom.detailUvMax.textContent = `${Number(daily.uv_index_max[i] ?? 0).toFixed(1)} UV`;
  }

  function renderQuickCities() {
    dom.quickCities.innerHTML = state.recentCities
      .map((city, idx) => {
        const isCurrent =
          state.currentLocation &&
          Math.abs(city.latitude - state.currentLocation.latitude) < 0.05 &&
          Math.abs(city.longitude - state.currentLocation.longitude) < 0.05;
        return `
          <button
            type="button"
            class="city-chip ${isCurrent ? "active" : ""}"
            data-quick-idx="${idx}"
          >
            ${escapeHtml(city.name)}
          </button>`;
      })
      .join("");
  }

  function startLocalClock() {
    if (state.clockTimer) clearInterval(state.clockTimer);

    const updateClock = () => {
      if (!state.weatherData || !state.weatherData.timezone) return;
      try {
        const now = new Date();
        dom.localTime.textContent = new Intl.DateTimeFormat("en-US", {
          timeZone: state.weatherData.timezone,
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }).format(now);
        dom.localDate.textContent = new Intl.DateTimeFormat("en-US", {
          timeZone: state.weatherData.timezone,
          weekday: "short",
          month: "short",
          day: "numeric",
        }).format(now);
      } catch {
        const { timePart, datePart } = parseIsoWallClock(state.weatherData.current.time);
        dom.localTime.textContent = timePart;
        dom.localDate.textContent = formatShortDate(datePart);
      }
    };

    updateClock();
    state.clockTimer = setInterval(updateClock, 15000);
  }

  /* ---------------- Autocomplete Suggestions ---------------- */

  let debounceTimer = null;

  function handleSearchInput() {
    clearTimeout(debounceTimer);
    const val = dom.cityInput.value.trim();
    if (val.length < 2) {
      closeSuggestions();
      return;
    }

    debounceTimer = setTimeout(async () => {
      try {
        const results = await searchCities(val);
        state.suggestions = results;
        state.activeSuggestionIdx = -1;
        renderSuggestions();
      } catch {
        closeSuggestions();
      }
    }, 260);
  }

  function renderSuggestions() {
    if (!state.suggestions.length) {
      closeSuggestions();
      return;
    }

    dom.suggestionsList.innerHTML = state.suggestions
      .map(
        (loc, i) => `
        <li
          class="suggestion-item ${i === state.activeSuggestionIdx ? "active" : ""}"
          role="option"
          data-suggest-idx="${i}"
          aria-selected="${i === state.activeSuggestionIdx}"
        >
          <div class="suggestion-main">
            <span class="suggestion-city">${escapeHtml(loc.name)}</span>
            <span class="suggestion-region">${escapeHtml(loc.region || "Global Location")}</span>
          </div>
          <span class="suggestion-coords">${loc.latitude.toFixed(2)}, ${loc.longitude.toFixed(2)}</span>
        </li>`
      )
      .join("");

    dom.suggestionsList.hidden = false;
    dom.cityInput.setAttribute("aria-expanded", "true");
  }

  function closeSuggestions() {
    dom.suggestionsList.hidden = true;
    dom.cityInput.setAttribute("aria-expanded", "false");
    state.suggestions = [];
    state.activeSuggestionIdx = -1;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => {
      const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
      return entities[ch];
    });
  }

  /* ---------------- Animated Canvas Weather Engine ---------------- */

  const weatherCanvasEngine = (() => {
    const canvas = dom.weatherCanvas;
    const ctx = canvas.getContext("2d");
    let width = 0;
    let height = 0;
    let mode = "clear-day";
    let particles = [];
    let rafId = null;
    let lightningTimer = 0;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedParticles();
    }

    function seedParticles() {
      particles = [];
      if (prefersReducedMotion.matches) return;

      if (mode === "rain" || mode === "thunderstorm") {
        const count = mode === "thunderstorm" ? 130 : 95;
        for (let i = 0; i < count; i++) {
          particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            len: 14 + Math.random() * 18,
            speed: 11 + Math.random() * 7,
            opacity: 0.18 + Math.random() * 0.34,
          });
        }
      } else if (mode === "snow") {
        for (let i = 0; i < 80; i++) {
          particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 1.5 + Math.random() * 3.2,
            speedY: 0.7 + Math.random() * 1.4,
            drift: Math.random() * Math.PI * 2,
            opacity: 0.3 + Math.random() * 0.55,
          });
        }
      } else if (mode === "clear-night") {
        for (let i = 0; i < 95; i++) {
          particles.push({
            x: Math.random() * width,
            y: Math.random() * height * 0.75,
            r: 0.7 + Math.random() * 1.6,
            phase: Math.random() * Math.PI * 2,
            speed: 0.015 + Math.random() * 0.025,
          });
        }
      } else if (mode === "cloudy-day" || mode === "cloudy-night" || mode === "fog") {
        const count = mode === "fog" ? 14 : 10;
        for (let i = 0; i < count; i++) {
          particles.push({
            x: Math.random() * width,
            y: Math.random() * height * 0.85,
            rx: 140 + Math.random() * 180,
            ry: 42 + Math.random() * 48,
            speed: 0.18 + Math.random() * 0.28,
            opacity: mode === "fog" ? 0.09 + Math.random() * 0.08 : 0.06 + Math.random() * 0.06,
          });
        }
      } else {
        // clear-day golden motes
        for (let i = 0; i < 34; i++) {
          particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 1.2 + Math.random() * 2.8,
            speedY: -0.18 - Math.random() * 0.25,
            speedX: (Math.random() - 0.5) * 0.25,
            opacity: 0.12 + Math.random() * 0.24,
          });
        }
      }
    }

    function step() {
      ctx.clearRect(0, 0, width, height);

      if (!prefersReducedMotion.matches && !document.hidden) {
        if (mode === "rain" || mode === "thunderstorm") {
          ctx.lineWidth = 1.3;
          ctx.lineCap = "round";
          for (const p of particles) {
            ctx.strokeStyle = `rgba(186, 230, 253, ${p.opacity})`;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - 3, p.y + p.len);
            ctx.stroke();

            p.x -= 1.8;
            p.y += p.speed;
            if (p.y > height) {
              p.y = -p.len;
              p.x = Math.random() * (width + 60);
            }
          }

          if (mode === "thunderstorm") {
            lightningTimer++;
            if (lightningTimer > 260 && Math.random() < 0.015) {
              lightningTimer = 0;
              dom.lightningFlash.classList.remove("flash");
              void dom.lightningFlash.offsetWidth;
              dom.lightningFlash.classList.add("flash");
            }
          }
        } else if (mode === "snow") {
          for (const p of particles) {
            p.drift += 0.02;
            p.x += Math.sin(p.drift) * 0.55;
            p.y += p.speedY;
            if (p.y > height + 8) {
              p.y = -8;
              p.x = Math.random() * width;
            }
            ctx.fillStyle = `rgba(248, 250, 252, ${p.opacity})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (mode === "clear-night") {
          for (const p of particles) {
            p.phase += p.speed;
            const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase));
            ctx.fillStyle = `rgba(224, 231, 255, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (mode === "cloudy-day" || mode === "cloudy-night" || mode === "fog") {
          for (const p of particles) {
            p.x += p.speed;
            if (p.x - p.rx > width) p.x = -p.rx;
            const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.rx);
            grad.addColorStop(0, `rgba(241, 245, 249, ${p.opacity})`);
            grad.addColorStop(1, "rgba(241, 245, 249, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          for (const p of particles) {
            p.x += p.speedX;
            p.y += p.speedY;
            if (p.y < -10) {
              p.y = height + 10;
              p.x = Math.random() * width;
            }
            ctx.fillStyle = `rgba(254, 240, 138, ${p.opacity})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(step);
    }

    function setWeather(nextMode) {
      if (mode !== nextMode) {
        mode = nextMode;
        seedParticles();
      }
    }

    function init() {
      resize();
      window.addEventListener("resize", resize);
      if (!rafId) rafId = requestAnimationFrame(step);
    }

    return { init, setWeather };
  })();

  /* ---------------- Event Listeners ---------------- */

  function bindEvents() {
    dom.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.activeSuggestionIdx >= 0 && state.suggestions[state.activeSuggestionIdx]) {
        const chosen = state.suggestions[state.activeSuggestionIdx];
        dom.cityInput.value = chosen.name;
        closeSuggestions();
        loadWeatherForLocation(chosen);
      } else {
        handleCitySearch(dom.cityInput.value);
      }
    });

    dom.cityInput.addEventListener("input", handleSearchInput);

    dom.cityInput.addEventListener("keydown", (e) => {
      if (dom.suggestionsList.hidden || !state.suggestions.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.activeSuggestionIdx = (state.activeSuggestionIdx + 1) % state.suggestions.length;
        renderSuggestions();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.activeSuggestionIdx =
          (state.activeSuggestionIdx - 1 + state.suggestions.length) % state.suggestions.length;
        renderSuggestions();
      } else if (e.key === "Escape") {
        closeSuggestions();
      }
    });

    dom.suggestionsList.addEventListener("click", (e) => {
      const item = e.target.closest(".suggestion-item");
      if (!item) return;
      const idx = Number(item.dataset.suggestIdx);
      const chosen = state.suggestions[idx];
      if (chosen) {
        dom.cityInput.value = chosen.name;
        closeSuggestions();
        loadWeatherForLocation(chosen);
      }
    });

    document.addEventListener("click", (e) => {
      if (!dom.searchWrapper.contains(e.target)) {
        closeSuggestions();
      }
    });

    dom.locateBtn.addEventListener("click", handleGeolocation);

    const switchUnit = (nextUnit) => {
      if (state.unit === nextUnit) return;
      state.unit = nextUnit;
      try {
        localStorage.setItem(STORAGE_KEYS.unit, nextUnit);
      } catch {
        /* ignore */
      }
      syncUnitButtons();
      renderAll();
    };

    dom.unitCelsius.addEventListener("click", () => switchUnit("C"));
    dom.unitFahrenheit.addEventListener("click", () => switchUnit("F"));

    dom.quickCities.addEventListener("click", (e) => {
      const chip = e.target.closest(".city-chip");
      if (!chip) return;
      const idx = Number(chip.dataset.quickIdx);
      const loc = state.recentCities[idx];
      if (loc) loadWeatherForLocation(loc);
    });

    dom.dailyList.addEventListener("click", (e) => {
      const row = e.target.closest(".day-row");
      if (!row) return;
      state.selectedDayIndex = Number(row.dataset.dayIdx);
      renderDailyForecast();
    });

    dom.retryBtn.addEventListener("click", () => {
      if (typeof state.lastFailedAction === "function") {
        state.lastFailedAction();
      }
    });

    dom.dismissBannerBtn.addEventListener("click", hideError);

    // Interactive Hover Tooltip on Hourly SVG Chart
    dom.hourlyChartWrap.addEventListener("mousemove", (e) => {
      const points = dom.hourlyChart._chartPoints;
      if (!points || !points.length) return;

      const rect = dom.hourlyChart.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * 840;

      let closest = points[0];
      let minDist = Math.abs(points[0].x - relX);
      for (const pt of points) {
        const d = Math.abs(pt.x - relX);
        if (d < minDist) {
          minDist = d;
          closest = pt;
        }
      }

      const crosshair = document.getElementById("chartCrosshair");
      const dot = document.getElementById("chartHoverDot");
      if (crosshair && dot) {
        crosshair.setAttribute("x1", closest.x.toFixed(1));
        crosshair.setAttribute("x2", closest.x.toFixed(1));
        crosshair.setAttribute("visibility", "visible");
        dot.setAttribute("cx", closest.x.toFixed(1));
        dot.setAttribute("cy", closest.y.toFixed(1));
        dot.setAttribute("visibility", "visible");
      }

      const leftPx = (closest.x / 840) * rect.width;
      const clampedLeft = Math.max(58, Math.min(rect.width - 58, leftPx));
      dom.chartTooltip.style.left = `${clampedLeft}px`;
      dom.chartTooltip.innerHTML = `
        <strong>${formatHourLabel(closest.item.time, closest.item.isNow)}</strong> •
        ${Math.round(closest.tVal)}°${state.unit} •
        ${closest.item.precipProb}% rain`;
      dom.chartTooltip.hidden = false;
    });

    dom.hourlyChartWrap.addEventListener("mouseleave", () => {
      dom.chartTooltip.hidden = true;
      const crosshair = document.getElementById("chartCrosshair");
      const dot = document.getElementById("chartHoverDot");
      if (crosshair) crosshair.setAttribute("visibility", "hidden");
      if (dot) dot.setAttribute("visibility", "hidden");
    });
  }

  function syncUnitButtons() {
    const isC = state.unit === "C";
    dom.unitCelsius.classList.toggle("active", isC);
    dom.unitCelsius.setAttribute("aria-pressed", String(isC));
    dom.unitFahrenheit.classList.toggle("active", !isC);
    dom.unitFahrenheit.setAttribute("aria-pressed", String(!isC));
  }

  /* ---------------- Initialization ---------------- */

  function init() {
    syncUnitButtons();
    renderQuickCities();
    bindEvents();
    weatherCanvasEngine.init();

    let initialCity = DEFAULT_CITIES[0];
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.lastCity);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.latitude === "number" && typeof parsed.longitude === "number") {
          initialCity = parsed;
        }
      }
    } catch {
      /* fallback to default */
    }

    loadWeatherForLocation(initialCity);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
