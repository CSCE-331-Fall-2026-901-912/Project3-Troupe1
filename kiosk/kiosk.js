let menuItems = [];
let addOns = [];

const screens = {
  menu: document.getElementById("menuScreen"),
  addon: document.getElementById("addonScreen"),
  cart: document.getElementById("cartScreen"),
  confirm: document.getElementById("confirmScreen")
};
const drinkGrid = document.getElementById("drinkGrid");
const addonList = document.getElementById("addonList");
const cartList = document.getElementById("cartList");
const categoryButtons = document.querySelectorAll(".category");

let currentCategory = "Milk Tea";
let selectedDrink = null;
let cart = [];
let translations = {};
let weatherState = "loading";
let textAssistanceMode = false;
let highContrastMode = false;
let languageRequest = 0;

const levels = [0, 25, 50, 75, 100, 125, 150];
const temperatures = ["Cold", "Hot"];
const drinkSizes = [
  { name: "Medium", multiplier: 1, upchargeCents: 0 },
  { name: "Large", multiplier: 1.25, upchargeCents: 50 }
];
const portions = [
  { name: "Light", multiplier: 0.75 },
  { name: "Regular", multiplier: 1 },
  { name: "Extra", multiplier: 1.25 }
];

let selectedSize = drinkSizes[0];
let selectedSweetness = 100;
let selectedTemperature = "Cold";
let selectedIce = 100;

const sizeOptions = document.getElementById("sizeOptions");
const sweetnessSection = document.getElementById("sweetnessSection");
const sweetnessOptions = document.getElementById("sweetnessOptions");
const temperatureOptions = document.getElementById("temperatureOptions");
const iceSection = document.getElementById("iceSection");
const iceOptions = document.getElementById("iceOptions");

const plainCategories = ["Water", "Food"];
let editingIndex = null;

function isPlain(item) {
  return plainCategories.includes(item.category);
}

function isSlushie(item) {
  return item.category === "Smoothie";
}

function plainTemperature(item) {
  return item.category === "Food" ? "Hot" : "Cold";
}

function addPlainToCart(item) {
  const existing = cart.find(entry => entry.id === item.id);
  if (existing) {
    existing.qty++;
  } else {
    cart.push({
      id: item.id,
      name: item.name,
      plain: true,
      addOns: [],
      addOnPortions: [],
      addOnIds: [],
      addOnAmounts: {},
      sizeName: drinkSizes[0].name,
      sizeMultiplier: 1,
      sweetness: null,
      temperature: plainTemperature(item),
      ice: null,
      qty: 1,
      total: item.price
    });
  }
  showCart();
}

function addOnPriceCents(price, multiplier) {
  return Math.round(Math.round(price * 100) * multiplier);
}

function renderChoices(container, choices, selectedValue, onSelect) {
  container.replaceChildren();
  choices.forEach(choice => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option-button";
    button.textContent = choice.label;
    button.setAttribute("aria-pressed", String(choice.value === selectedValue));
    button.addEventListener("click", () => {
      onSelect(choice.value);
      for (const option of container.children) {
        option.setAttribute("aria-pressed", String(option === button));
      }
    });
    container.appendChild(button);
  });
}

const chatQuestions = [
  { question: "How has your day been?", choices: ["Great", "Pretty good", "Average", "Stressful", "Exhausting", "Not the best"] },
  { question: "How are you feeling right now?", choices: ["Happy", "Tired", "Stressed", "Relaxed", "Excited", "Adventurous"] },
  { question: "What are you craving?", choices: ["Fruity", "Creamy", "Refreshing", "Sweet", "Coffee", "Surprise me"] }
];
let chatAnswers = [];
let chatRecommendations = [];
let chatLoading = false;
let chatError = "";
let chatRequest = null;


const categoryLabels = { Seasonal: "Seasonal Drink" };
const assistanceMessages = {
  menu: "Step 1: Select a drink category, then choose your preferred drink from the menu.",
  addon: "Step 2: Choose any additional toppings. Check the total price before adding your drink to the cart.",
  cart: "Step 3: Review your drinks, quantities, and total price. Select Checkout when you are ready.",
  confirm: "Your order has been received. Please keep your order number and use it to identify your order at the pickup counter."
};

function t(text) {
  return translations[text] || text;
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function applyLanguage() {
  document.querySelectorAll("[data-i18n]").forEach(element => {
    element.textContent = t(element.dataset.i18n);
  });
}

async function setLanguage(lang) {
  const request = ++languageRequest;
  const note = document.getElementById("languageNote");
  let loaded = {};
  note.textContent = "";

  if (lang !== "en") {
    try {
      const response = await fetch("/api/kiosk/translations?lang=" + lang);
      if (!response.ok) throw new Error("Request failed");
      loaded = (await response.json()).translations;
    } catch (error) {
      if (request !== languageRequest) return;
      note.textContent = "Translation unavailable";
      lang = "en";
    }
  }

  if (request !== languageRequest) return;
  translations = loaded;
  document.documentElement.lang = lang;
  document.querySelectorAll(".lang").forEach(button => {
    button.classList.toggle("active", button.dataset.lang === lang);
  });
  applyLanguage();
  showCategory(currentCategory);
  renderWeatherRecommendations(weatherState);
}

function showScreen(name) {
  Object.keys(screens).forEach(key => {
    screens[key].style.display = key === name ? "flex" : "none";
  });
  updateAssistanceMessage(name);
}

function cartTotal() {
  return cart.reduce((sum, item) => sum + item.total * item.qty, 0);
}

function updateCartBar() {
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  document.getElementById("cartCount").textContent = t("Cart") + " (" + count + ")";
  document.getElementById("cartBarTotal").textContent = "$" + cartTotal().toFixed(2);
}

function showCategory(category) {
  currentCategory = category;
  const isChat = category === "Chatbot";
  document.getElementById("categoryHeading").textContent = t(isChat ? "AI Drink Finder" : categoryLabels[category] || category);
  document.getElementById("chatbot").hidden = !isChat;
  drinkGrid.style.display = isChat ? "none" : "";
  document.querySelector(".weather-panel").style.display = isChat ? "none" : "";
  drinkGrid.innerHTML = "";

  categoryButtons.forEach(button => {
    button.classList.toggle("active", button.dataset.category === category);
  });

  if (isChat) {
    renderChat();
    updateCartBar();
    showScreen("menu");
    return;
  }

  const visibleItems = menuItems.filter(item => item.category === category);

  visibleItems
    .forEach(item => {
      const drink = document.createElement("button");
      drink.className = "item";
      drink.innerHTML = `<img src="../images/${item.id}.png" alt="${esc(t(item.name))}" onerror="this.remove()"><strong>${esc(t(item.name))}</strong><span>$${item.price.toFixed(2)}</span>`;
      drink.addEventListener("click", () => showAddOns(item));
      drinkGrid.appendChild(drink);
    });

  updateCartBar();
  showScreen("menu");
}

function showAddOns(item, existing = null, editIndex = null) {
  if (isPlain(item) && editIndex === null) {
    addPlainToCart(item);
    return;
  }

  editingIndex = editIndex;
  selectedDrink = item;
  const slushie = isSlushie(item);
  const addButton = document.getElementById("addToCart");
  addButton.dataset.i18n = editIndex === null ? "Add to Cart" : "Update Cart";
  addButton.textContent = t(addButton.dataset.i18n);
  document.getElementById("drinkName").textContent = t(item.name);
  document.getElementById("basePrice").textContent = t("Base Price") + ": $" + item.price.toFixed(2);
  addonList.innerHTML = "";

  selectedSize = existing ? drinkSizes.find(size => size.name === existing.sizeName) : drinkSizes[0];
  selectedSweetness = existing ? existing.sweetness : 100;
  selectedTemperature = existing ? existing.temperature : "Cold";
  selectedIce = existing && existing.ice !== null ? existing.ice : 100;

  renderChoices(
    sizeOptions,
    drinkSizes.map(size => ({
      value: size,
      label: t(size.name) + (size.upchargeCents ? " (+$" + (size.upchargeCents / 100).toFixed(2) + ")" : "")
    })),
    selectedSize,
    size => { selectedSize = size; updateCustomTotal(); }
  );

  sweetnessSection.hidden = false;
  renderChoices(
    sweetnessOptions,
    levels.map(level => ({ value: level, label: level + "%" })),
    selectedSweetness,
    level => { selectedSweetness = level; }
  );

  renderChoices(
    temperatureOptions,
    (slushie ? ["Cold"] : temperatures).map(temperature => ({ value: temperature, label: t(temperature) })),
    selectedTemperature,
    temperature => {
      selectedTemperature = temperature;
      iceSection.hidden = slushie || temperature !== "Cold";
    }
  );

  document.getElementById("temperatureNote").hidden = !slushie;
  iceSection.hidden = slushie || selectedTemperature !== "Cold";
  renderChoices(
    iceOptions,
    levels.map(level => ({ value: level, label: level + "%" })),
    selectedIce,
    level => { selectedIce = level; }
  );

  const available = addOns.filter(addOn => addOn.menuItemIds.includes(item.id));

  if (available.length === 0) {
    addonList.innerHTML = "<p>" + t("No optional add-ons for this drink.") + "</p>";
  }

  available.forEach(addOn => {
    const row = document.createElement("div");
    row.className = "addon-option";

    const label = document.createElement("label");
    label.className = "addon-label";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = addOn.id;
    const name = document.createElement("span");
    name.textContent = t(addOn.name);
    label.append(input, name);

    let portionIndex = 1;
    if (existing && existing.addOnIds.includes(addOn.id)) {
      input.checked = true;
      portionIndex = Math.max(0, portions.findIndex(portion => portion.multiplier === existing.addOnAmounts[addOn.id]));
    }

    const selector = document.createElement("div");
    selector.className = "portion-selector";
    const previous = document.createElement("button");
    previous.type = "button";
    previous.textContent = "‹";
    previous.setAttribute("aria-label", t("Light") + ": " + t(addOn.name));
    const amount = document.createElement("span");
    amount.className = "portion-name";
    amount.setAttribute("aria-live", "polite");
    const next = document.createElement("button");
    next.type = "button";
    next.textContent = "›";
    next.setAttribute("aria-label", t("Extra") + ": " + t(addOn.name));
    selector.append(previous, amount, next);

    const price = document.createElement("span");
    price.className = "addon-price";

    function refreshPortion() {
      const portion = portions[portionIndex];
      input.dataset.multiplier = portion.multiplier;
      amount.textContent = t(portion.name);
      price.textContent = "+$" + (addOnPriceCents(addOn.price, portion.multiplier) / 100).toFixed(2);
      previous.disabled = !input.checked || portionIndex === 0;
      next.disabled = !input.checked || portionIndex === portions.length - 1;
      updateCustomTotal();
    }

    input.addEventListener("change", refreshPortion);
    previous.addEventListener("click", () => {
      if (input.checked && portionIndex > 0) {
        portionIndex--;
        refreshPortion();
      }
    });
    next.addEventListener("click", () => {
      if (input.checked && portionIndex < portions.length - 1) {
        portionIndex++;
        refreshPortion();
      }
    });

    row.append(label, selector, price);
    addonList.appendChild(row);
    refreshPortion();
  });

  updateCustomTotal();
  showScreen("addon");
}

function getSelectedAddOns() {
  return Array.from(addonList.querySelectorAll("input:checked")).map(input => {
    const addOn = addOns.find(addOn => addOn.id === Number(input.value));
    return { ...addOn, multiplier: Number(input.dataset.multiplier) };
  });
}

function getDrinkTotal(selected) {
  let cents = Math.round(selectedDrink.price * 100) + selectedSize.upchargeCents;
  selected.forEach(addOn => {
    cents += addOnPriceCents(addOn.price, addOn.multiplier);
  });
  return cents / 100;
}

function updateCustomTotal() {
  if (!selectedDrink) return;
  const total = getDrinkTotal(getSelectedAddOns());
  document.getElementById("customTotal").textContent = t("Total") + ": $" + total.toFixed(2);
}

function showCart() {
  cartList.innerHTML = "";

  if (cart.length === 0) {
    cartList.innerHTML = "<p>" + t("Your cart is empty.") + "</p>";
  }

  cart.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "cart-item";
    row.innerHTML = `
      <div>
        <img src="../images/${item.id}.png" alt="${esc(t(item.name))}">
        <div class="cart-text">
          <strong>${esc(t(item.name))}</strong>
          ${item.plain ? "" : `
          <small>${item.addOns.length ? esc(item.addOns.map((name, i) => t(name) + " (" + t(item.addOnPortions[i]) + ")").join(", ")) : t("No add-ons")}</small>
          <small>${esc(t("Size"))}: ${esc(t(item.sizeName))}</small>
          ${item.sweetness === null ? "" : `<small>${esc(t("Sweetness"))}: ${item.sweetness}%</small>`}
          <small>${esc(t("Temperature"))}: ${esc(t(item.temperature))}</small>
          ${item.ice === null ? "" : `<small>${esc(t("Ice"))}: ${item.ice}%</small>`}`}
        </div>
      </div>
      <div class="qty">
        <button class="qty-button minus">-</button>
        <span>${item.qty}</span>
        <button class="qty-button plus">+</button>
      </div>
      <span>$${(item.total * item.qty).toFixed(2)}</span>
      ${item.plain ? "" : `<button class="edit">${t("Edit")}</button>`}
      <button class="remove">${t("Remove")}</button>
    `;
    const editButton = row.querySelector(".edit");
    if (editButton) {
      editButton.addEventListener("click", () => {
        const menuItem = menuItems.find(drink => drink.id === item.id);
        if (menuItem) showAddOns(menuItem, item, index);
      });
    }
    row.querySelector(".minus").addEventListener("click", () => {
      item.qty--;
      if (item.qty === 0) cart.splice(index, 1);
      showCart();
    });
    row.querySelector(".plus").addEventListener("click", () => {
      item.qty++;
      showCart();
    });
    row.querySelector(".remove").addEventListener("click", () => {
      cart.splice(index, 1);
      showCart();
    });
    cartList.appendChild(row);
  });

  document.getElementById("cartTotal").textContent = t("Total") + ": $" + cartTotal().toFixed(2);
  updateCartBar();
  showScreen("cart");
}

async function loadMenu() {
  try {
    const response = await fetch("/api/kiosk/menu");
    if (!response.ok) throw new Error("Request failed");
    const data = await response.json();
    menuItems = data.menuItems;
    addOns = data.addOns;
  } catch (error) {
    menuItems = [];
    addOns = [];
  }
}

async function startKiosk() {
  await loadMenu();
  showCategory(currentCategory);
  if (menuItems.length === 0) {
    drinkGrid.innerHTML = "<p>" + t("The menu is unavailable right now.") + "</p>";
  }
  initializeWeather();
}

categoryButtons.forEach(button => {
  button.addEventListener("click", () => showCategory(button.dataset.category));
});

function addChatMessage(text, customer = false) {
  const message = document.createElement("p");
  message.className = customer ? "chat-message customer-message" : "chat-message";
  message.textContent = text;
  document.getElementById("chatMessages").appendChild(message);
}

function addChatButton(text, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chat-button";
  button.textContent = t(text);
  button.addEventListener("click", action);
  document.getElementById("chatChoices").appendChild(button);
}

function renderChat() {
  const messages = document.getElementById("chatMessages");
  const choices = document.getElementById("chatChoices");
  messages.replaceChildren();
  choices.replaceChildren();

  const weather = validWeather(weatherState)
    ? t("College Station") + " · " + Math.round(weatherState.temperature_2m) + "°F · " + weatherDescription(weatherState.weather_code)
    : t(weatherState === "loading" ? "Checking College Station weather…" : "Weather unavailable");
  const weatherLine = document.createElement("p");
  weatherLine.className = "chat-weather";
  weatherLine.textContent = weather;
  messages.appendChild(weatherLine);

  addChatMessage(t("Don't know what to order? Tell me how your day has been and how you're feeling, and I'll recommend a drink for you!"));
  chatAnswers.forEach((answer, index) => {
    addChatMessage(t(chatQuestions[index].question));
    addChatMessage(t(answer), true);
  });

  if (chatAnswers.length < chatQuestions.length) {
    const question = chatQuestions[chatAnswers.length];
    addChatMessage(t(question.question));
    [...question.choices, "Skip"].forEach(answer => {
      addChatButton(answer, () => {
        chatAnswers.push(answer);
        if (chatAnswers.length === chatQuestions.length) requestRecommendation();
        else renderChat();
      });
    });
  } else {
    // Keep earlier recommendations in the conversation, even after changing language.
    const lang = document.documentElement.lang;
    chatRecommendations.forEach((recommendation, index) => {
      if (index > 0) addChatMessage(t("Recommend Something Else"), true);
      addChatMessage(recommendation.explanations[lang] || recommendation.explanations.en);
      const item = menuItems.find(drink => drink.id === recommendation.menuItemId);
      if (!item) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "item chat-drink";
      button.innerHTML = `<img src="../images/${item.id}.png" alt="" onerror="this.remove()"><div><strong>${esc(t(item.name))}</strong><span>$${item.price.toFixed(2)}</span><span class="chat-select">${esc(t("Select This Drink"))}</span></div>`;
      button.addEventListener("click", () => showAddOns(item));
      messages.appendChild(button);
    });

    if (chatLoading) {
      const loading = document.createElement("p");
      loading.className = "chat-message chat-loading";
      loading.textContent = t("Finding a drink for you...");
      messages.appendChild(loading);
    } else if (chatError) {
      addChatMessage(t(chatError));
      if (chatError !== "You've seen every available drink. Start over to get new suggestions.") {
        addChatButton("Try Again", requestRecommendation);
      }
    } else if (chatRecommendations.length < menuItems.length) {
      addChatButton("Recommend Something Else", requestRecommendation);
    } else {
      addChatMessage(t("You've seen every available drink. Start over to get new suggestions."));
    }
  }
  messages.scrollTop = messages.scrollHeight;
}

async function requestRecommendation() {
  if (chatLoading || chatAnswers.length !== chatQuestions.length) return;
  chatLoading = true;
  chatError = "";
  const controller = new AbortController();
  chatRequest = controller;
  renderChat();

  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch("/api/kiosk/recommendation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        answers: chatAnswers,
        weather: validWeather(weatherState) ? weatherState : null,
        excludedIds: chatRecommendations.map(item => item.menuItemId)
      })
    });
    const data = await response.json();
    if (chatRequest !== controller) return;
    if (!response.ok) {
      chatError = response.status === 409 ? "You've seen every available drink. Start over to get new suggestions."
        : response.status === 429 ? "Too many requests. Please try again in a moment."
        : "I couldn't find a drink right now. Please try again or browse the menu.";
      return;
    }
    if (!menuItems.some(item => item.id === data.menuItemId) ||
        chatRecommendations.some(item => item.menuItemId === data.menuItemId) ||
        !data.explanations || !["en", "es", "fr"].every(lang => typeof data.explanations[lang] === "string")) {
      throw new Error("Invalid recommendation");
    }
    chatRecommendations.push(data);
  } catch (error) {
    if (chatRequest === controller) chatError = "I couldn't find a drink right now. Please try again or browse the menu.";
  } finally {
    clearTimeout(timeout);
    if (chatRequest === controller) {
      chatRequest = null;
      chatLoading = false;
      if (currentCategory === "Chatbot") renderChat();
    }
  }
}

function resetChat() {
  if (chatRequest) chatRequest.abort();
  chatRequest = null;
  chatAnswers = [];
  chatRecommendations = [];
  chatLoading = false;
  chatError = "";
  renderChat();
}

document.getElementById("chatStartOver").addEventListener("click", resetChat);

document.getElementById("addToCart").addEventListener("click", () => {
  const selected = getSelectedAddOns();
  const hot = selectedTemperature === "Hot";
  const entry = {
    id: selectedDrink.id,
    name: selectedDrink.name,
    addOns: selected.map(addOn => addOn.name),
    addOnPortions: selected.map(addOn => portions.find(portion => portion.multiplier === addOn.multiplier).name),
    addOnIds: selected.map(addOn => addOn.id),
    addOnAmounts: Object.fromEntries(selected.map(addOn => [addOn.id, addOn.multiplier])),
    sizeName: selectedSize.name,
    sizeMultiplier: selectedSize.multiplier,
    sweetness: selectedSweetness,
    temperature: selectedTemperature,
    ice: hot ? null : selectedIce,
    qty: 1,
    total: getDrinkTotal(selected)
  };
  if (editingIndex !== null) {
    entry.qty = cart[editingIndex].qty;
    cart[editingIndex] = entry;
    editingIndex = null;
  } else {
    cart.push(entry);
  }
  showCart();
});

async function placeOrder() {
  const button = document.getElementById("checkoutButton");
  const message = document.getElementById("checkoutMessage");

  button.disabled = true;
  message.textContent = t("Placing your order...");

  try {
    const response = await fetch("/api/kiosk/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map(item => ({
          id: item.id,
          qty: item.qty,
          addOnIds: item.addOnIds,
          addOnAmounts: item.addOnAmounts,
          sizeMultiplier: item.sizeMultiplier,
          sweetnessLevel: item.sweetness,
          iceLevel: item.temperature === "Hot" ? 0 : item.ice,
          temperature: item.temperature
        }))
      })
    });
    const order = await response.json();
    if (!response.ok) {
      if (order.code === "INVALID_SWEETNESS") {
        message.textContent = t("Remove the drink with an invalid sweetness selection and add it again.");
      } else {
        message.textContent = response.status === 409
          ? t("Sorry, some ingredients for your order are sold out.")
          : t("We couldn't place your order. Please try again.");
      }
      return;
    }

    cart = [];
    resetChat();
    selectedDrink = null;
    message.textContent = "";
    document.getElementById("confirmMessage").textContent =
      t("Order number") + ": " + order.orderId + ". " + t("Total") + ": $" + Number(order.total).toFixed(2);
    updateCartBar();
    showScreen("confirm");
  } catch (error) {
    message.textContent = t("We couldn't place your order. Please try again.");
  } finally {
    button.disabled = false;
  }
}

const checkoutDialog = document.getElementById("checkoutDialog");
document.getElementById("checkoutButton").addEventListener("click", () => {
  if (cart.length === 0) {
    document.getElementById("checkoutMessage").textContent = t("Your cart is empty.");
    return;
  }
  checkoutDialog.showModal();
});
document.getElementById("checkoutNo").addEventListener("click", () => checkoutDialog.close());
document.getElementById("checkoutYes").addEventListener("click", () => {
  checkoutDialog.close();
  placeOrder();
});

document.getElementById("textAssistanceToggle").addEventListener("click", () => {
    textAssistanceMode = !textAssistanceMode;

    const button = document.getElementById("textAssistanceToggle");

    button.textContent = textAssistanceMode
        ? "Text Assistance: ON"
        : "Text Assistance: OFF";

    button.classList.toggle("active", textAssistanceMode);
    button.setAttribute("aria-pressed", String(textAssistanceMode));

    updateAssistanceMessage("menu");
});

document.getElementById("highContrastToggle").addEventListener("click", () => {
    highContrastMode = !highContrastMode;

    const button = document.getElementById("highContrastToggle");

    button.textContent = highContrastMode
        ? "High Contrast: ON"
        : "High Contrast: OFF";

    button.classList.toggle("active", highContrastMode);
    button.setAttribute("aria-pressed", String(highContrastMode));

    document.body.classList.toggle("high-contrast", highContrastMode);
});

function resetOrder() {
  cart = [];
  selectedDrink = null;
  resetChat();
  document.getElementById("checkoutMessage").textContent = "";
  showCategory("Milk Tea");
}

const resetDialog = document.getElementById("resetDialog");
document.getElementById("resetOrder").addEventListener("click", () => resetDialog.showModal());
document.getElementById("cancelReset").addEventListener("click", () => resetDialog.close());
document.getElementById("confirmReset").addEventListener("click", () => {
  resetDialog.close();
  resetOrder();
});
document.getElementById("newOrder").addEventListener("click", resetOrder);
document.getElementById("addonBack").addEventListener("click", () => {
  if (editingIndex !== null) {
    editingIndex = null;
    showCart();
  } else {
    showCategory(currentCategory);
  }
});
document.getElementById("keepShopping").addEventListener("click", () => showCategory(currentCategory));
document.getElementById("cartLink").addEventListener("click", showCart);
const languageToggle = document.getElementById("languageToggle");
const languageList = document.getElementById("languageList");

function setLanguageMenu(open) {
  languageList.hidden = !open;
  languageToggle.setAttribute("aria-expanded", String(open));
}

languageToggle.addEventListener("click", event => {
  event.stopPropagation();
  setLanguageMenu(languageList.hidden);
});

document.addEventListener("click", () => setLanguageMenu(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape") setLanguageMenu(false);
});

document.querySelectorAll(".lang").forEach(button => {
  button.addEventListener("click", () => {
    setLanguageMenu(false);
    setLanguage(button.dataset.lang);
  });
});


// Fixed store location: replace these coordinates if the store moves.
// This browser-only version makes no customer geolocation request.
const WEATHER_CONFIG = {
  latitude: 30.628,
  longitude: -96.334,
  cacheMs: 15 * 60 * 1000,
  timeoutMs: 5000
};
const weatherCacheKey = "jade-weather-v1:" +
  WEATHER_CONFIG.latitude + "," + WEATHER_CONFIG.longitude;

function validWeather(value) {
  return value && Number.isFinite(value.temperature_2m) &&
    Number.isFinite(value.apparent_temperature) &&
    Number.isInteger(value.weather_code);
}

function weatherDescription(code) {
  if (code === 0) return t("Clear");
  if ([1, 2, 3].includes(code)) return t("Partly cloudy / cloudy");
  if ([45, 48].includes(code)) return t("Foggy");
  if ([51, 53, 55, 56, 57].includes(code)) return t("Drizzle");
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return t("Rain");
  if ([71, 73, 75, 77, 85, 86].includes(code)) return t("Snow");
  if ([95, 96, 99].includes(code)) return t("Thunderstorms");
  return t("Current conditions");
}

function recommendationIds(weather) {
  if (!weather || weather === "loading") return [1, 4, 12];
  // Temperature takes priority; these are menu suggestions, not hot-drink options.
  if (weather.apparent_temperature >= 80) return [9, 11, 21];
  if (weather.apparent_temperature < 60) return [2, 4, 8];
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]
    .includes(weather.weather_code)) return [1, 4, 8];
  return [1, 3, 12];
}

function renderWeatherRecommendations(weather) {
  const status = document.getElementById("weatherStatus");
  const picks = document.getElementById("weatherPicks");
  weatherState = weather;
  if (currentCategory === "Chatbot") renderChat();
  if (weather === "loading") {
    status.textContent = t("Checking College Station weather…");
  } else if (weather) {
    const message = weather.apparent_temperature >= 80
      ? t("Cool off with a fruity favorite.")
      : weather.apparent_temperature < 60
        ? t("Enjoy a rich milk tea today.")
        : t("Find your next favorite boba.");
    status.textContent = t("College Station") + " · " +
      Math.round(weather.temperature_2m) + "°F · " + t("Feels like") + " " +
      Math.round(weather.apparent_temperature) + "°F · " +
      weatherDescription(weather.weather_code) + ". " + message;
  } else {
    status.textContent = t("Weather unavailable — try one of these favorites.");
  }
  picks.replaceChildren();
  recommendationIds(weather).forEach(id => {
    const item = menuItems.find(drink => drink.id === id);
    if (!item) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "item";
    const name = document.createElement("strong");
    name.textContent = t(item.name);
    const price = document.createElement("span");
    price.textContent = "$" + item.price.toFixed(2);
    button.append(name, price);
    button.addEventListener("click", () => showAddOns(item));
    picks.appendChild(button);
  });
}

async function initializeWeather() {
  // Keep picks usable while the request runs.
  renderWeatherRecommendations("loading");
  try {
    const cached = JSON.parse(localStorage.getItem(weatherCacheKey));
    const age = cached && Date.now() - cached.savedAt;
    if (cached && Number.isFinite(age) && age >= 0 &&
        age < WEATHER_CONFIG.cacheMs && validWeather(cached.current)) {
      renderWeatherRecommendations(cached.current);
      return;
    }
  } catch {
    // Blocked storage or invalid cache must not interrupt ordering.
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WEATHER_CONFIG.timeoutMs);
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude: WEATHER_CONFIG.latitude,
      longitude: WEATHER_CONFIG.longitude,
      current: "temperature_2m,apparent_temperature,weather_code",
      temperature_unit: "fahrenheit",
      timezone: "America/Chicago"
    }).toString();
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error("Weather request failed");
    const data = await response.json();
    if (!validWeather(data.current)) throw new Error("Invalid weather response");
    renderWeatherRecommendations(data.current);
    try {
      localStorage.setItem(weatherCacheKey,
        JSON.stringify({ savedAt: Date.now(), current: data.current }));
    } catch {
      // Weather still works if browser storage is unavailable.
    }
  } catch {
    renderWeatherRecommendations(null);
  } finally {
    clearTimeout(timeout);
  }
}

function updateAssistanceMessage(screenName) {
  const messages = {
    menu: document.getElementById("menuAssistance"),
    addon: document.getElementById("addonAssistance"),
    cart: document.getElementById("cartAssistance"),
    confirm: document.getElementById("confirmAssistance")
  };

  Object.keys(messages).forEach(key => {
    messages[key].hidden = !textAssistanceMode || key !== screenName;
    if (textAssistanceMode && key === screenName) {
      messages[key].textContent = key === "menu" && currentCategory === "Chatbot"
        ? t("Tap an answer to each question, then select a drink to customize it.")
        : assistanceMessages[key];
    }
  });
}

// Fetch once per page load; keep recommendations stable while a customer orders.
startKiosk();
