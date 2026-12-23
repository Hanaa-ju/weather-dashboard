// Weather data comes from Open-Meteo, which needs no API key.

const DEFAULT_CITY = "San Francisco";

// Weather code -> [description, day icon, night icon (optional)]
const WEATHER = {
    0: ["Clear sky", "☀️", "🌙"],
    1: ["Mainly clear", "🌤️", "🌙"],
    2: ["Partly cloudy", "⛅", "☁️"],
    3: ["Overcast", "☁️"],
    45: ["Fog", "🌫️"],
    48: ["Freezing fog", "🌫️"],
    51: ["Light drizzle", "🌦️", "🌧️"],
    53: ["Drizzle", "🌦️", "🌧️"],
    55: ["Heavy drizzle", "🌧️"],
    56: ["Light freezing drizzle", "🌧️"],
    57: ["Freezing drizzle", "🌧️"],
    61: ["Light rain", "🌦️", "🌧️"],
    63: ["Rain", "🌧️"],
    65: ["Heavy rain", "🌧️"],
    66: ["Light freezing rain", "🌧️"],
    67: ["Freezing rain", "🌧️"],
    71: ["Light snow", "🌨️"],
    73: ["Snow", "🌨️"],
    75: ["Heavy snow", "❄️"],
    77: ["Snow grains", "🌨️"],
    80: ["Light showers", "🌦️", "🌧️"],
    81: ["Showers", "🌧️"],
    82: ["Heavy showers", "🌧️"],
    85: ["Light snow showers", "🌨️"],
    86: ["Heavy snow showers", "❄️"],
    95: ["Thunderstorm", "⛈️"],
    96: ["Thunderstorm with hail", "⛈️"],
    99: ["Thunderstorm with heavy hail", "⛈️"]
};

const byId = (id) => document.getElementById(id);

function setText(id, text) {
    byId(id).textContent = text;
}

function showStatus(message, isError = false) {
    byId("status").textContent = message;
    byId("status").classList.toggle("error", isError);
}

function describe(code, isDay = true) {
    const [text, dayIcon, nightIcon] = WEATHER[code] || ["Unknown", "🌡️"];
    return { text, icon: isDay ? dayIcon : nightIcon || dayIcon };
}

function withUnit(value, unit) {
    return value === null || value === undefined ? "--" : value + unit;
}

function degrees(value) {
    return value === null || value === undefined ? "--" : Math.round(value) + "°";
}

async function getJson(url) {
    let response;

    try {
        response = await fetch(url);
    } catch {
        throw new Error("Could not connect. Check your internet and try again.");
    }

    if (!response.ok) {
        throw new Error(`Weather service error (${response.status}). Please try again later.`);
    }

    return response.json();
}

async function findCity(name) {
    const params = new URLSearchParams({ name, count: 1, language: "en" });
    const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);

    if (!data.results || data.results.length === 0) {
        throw new Error(`City "${name}" was not found. Check the spelling.`);
    }

    return data.results[0];
}

function getForecast(place) {
    const params = new URLSearchParams({
        latitude: place.latitude,
        longitude: place.longitude,
        current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
        hourly: "temperature_2m,weather_code,precipitation_probability,visibility,is_day",
        daily: "weather_code,temperature_2m_max,temperature_2m_min",
        timezone: "auto",
        forecast_days: 7
    });

    return getJson(`https://api.open-meteo.com/v1/forecast?${params}`);
}

function formatHour(time) {
    const hour = Number(time.slice(11, 13));
    return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

function formatDay(date, index) {
    if (index === 0) return "Today";
    return new Date(date + "T00:00:00Z")
        .toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

// Builds one forecast tile: label, icon, value
function createTile(className, label, icon, value) {
    const tile = document.createElement("div");
    tile.className = className;

    const labelElement = document.createElement("span");
    labelElement.textContent = label;

    const iconElement = document.createElement("span");
    iconElement.textContent = icon;

    const valueElement = document.createElement("b");
    valueElement.textContent = value;

    tile.append(labelElement, iconElement, valueElement);
    return tile;
}

function render(place, forecast) {
    const { current, hourly, daily } = forecast;
    const now = describe(current.weather_code, current.is_day === 1);

    // Position of the current hour in the hourly lists (city's local time)
    const currentHour = current.time.slice(0, 13);
    const start = Math.max(0, hourly.time.findIndex((time) => time.startsWith(currentHour)));
    const visibility = hourly.visibility[start];

    setText("city", place.country ? `${place.name}, ${place.country}` : place.name);
    setText("temp", degrees(current.temperature_2m));
    setText("icon", now.icon);
    setText("description", now.text);
    setText("wind", withUnit(current.wind_speed_10m, " km/h"));
    setText("humidity", withUnit(current.relative_humidity_2m, "%"));
    setText("visibility", visibility == null ? "--" : Math.round(visibility / 1000) + " km");
    setText("precipitation", withUnit(hourly.precipitation_probability[start], "%"));

    // Now, then every 2 hours
    byId("hours").replaceChildren(...[0, 2, 4, 6].map((offset) => {
        if (offset === 0) {
            return createTile("hour", "Now", now.icon, degrees(current.temperature_2m));
        }

        const i = start + offset;
        const { icon } = describe(hourly.weather_code[i], hourly.is_day[i] === 1);
        return createTile("hour", formatHour(hourly.time[i]), icon, degrees(hourly.temperature_2m[i]));
    }));

    byId("weekDays").replaceChildren(...daily.time.map((date, i) => {
        const high = degrees(daily.temperature_2m_max[i]);
        const low = degrees(daily.temperature_2m_min[i]);
        return createTile("day", formatDay(date, i), describe(daily.weather_code[i]).icon, `${high} / ${low}`);
    }));
}

async function searchWeather(city) {
    if (city === "") {
        showStatus("Please enter a city name.", true);
        return;
    }

    byId("searchButton").disabled = true;
    showStatus("Loading weather...");

    try {
        const place = await findCity(city);
        render(place, await getForecast(place));
        showStatus("");
    } catch (error) {
        console.error(error);
        showStatus(error.message, true);
    } finally {
        byId("searchButton").disabled = false;
    }
}

// Runs on button click and on Enter
byId("searchForm").addEventListener("submit", (event) => {
    event.preventDefault();
    searchWeather(byId("cityInput").value.trim());
});

searchWeather(DEFAULT_CITY);
