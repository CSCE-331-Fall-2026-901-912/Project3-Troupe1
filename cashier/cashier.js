
let menuItems = [];
let addOns = [];

const maxOrderQuantity = 100;
const sweetnessLevels = [0, 25, 50, 75, 100, 125, 150];
const temperatures = ["Cold", "Hot"];
const iceLevels = [0, 25, 50, 75, 100, 125, 150];

const drinkSizes = [
    { name: "Medium", label: "Medium", multiplier: 1, upchargeCents: 0 },
    { name: "Large", label: "Large", multiplier: 1.25, upchargeCents: 50 }
];

const portions = [
    { name: "Light", multiplier: 0.75 },
    { name: "Regular", multiplier: 1 },
    { name: "Extra", multiplier: 1.25 }
];

function addOnPriceCents(price, multiplier) {
    return Math.round(Math.round(price * 100) * multiplier);
}

const menuGrid = document.getElementById("menuGrid");
const drinkGrid = document.getElementById("drinkGrid");
const menuTitle = document.getElementById("menuTitle");
const backButton = document.getElementById("backButton");
const customization = document.getElementById("customization");
const addonList = document.getElementById("addonList");
const sizeOptions = document.getElementById("sizeOptions");
const sweetnessSection = document.getElementById("sweetnessSection");
const sweetnessOptions = document.getElementById("sweetnessOptions");
const temperatureOptions = document.getElementById("temperatureOptions");
const iceSection = document.getElementById("iceSection");
const iceOptions = document.getElementById("iceOptions");
const orderList = document.getElementById("orderList");
const popularDrinks = document.getElementById("popularDrinks");

let currentCategory = "";
let selectedDrink = null;
let selectedSize = drinkSizes[0];
let selectedSweetness = 100;
let selectedTemperature = "Cold";
let selectedIce = 100;
let currentOrder = [];
let editingItem = null;
let checkoutInProgress = false;

// Get the menu and add-ons from PostgreSQL when the page loads
async function loadCashierMenu() {
    try {
        const [menuResponse, addOnResponse] = await Promise.all([
            fetch("/api/cashier/menu"),
            fetch("/api/cashier/add-ons")
        ]);

        if (!menuResponse.ok || !addOnResponse.ok) {
            throw new Error("Could not load the cashier menu");
        }

        const [menuData, addOnData] = await Promise.all([
            menuResponse.json(),
            addOnResponse.json()
        ]);

        if (!Array.isArray(menuData) || !Array.isArray(addOnData)) {
            throw new Error("Unexpected menu data from the server");
        }

        // PostgreSQL DECIMAL values arrive as strings, so convert prices to numbers
        menuItems = menuData.map(item => ({
            id: Number(item.id),
            name: item.name,
            category: item.category,
            price: Number(item.price)
        }));

        addOns = addOnData.map(addOn => ({
            id: Number(addOn.id),
            name: addOn.name,
            price: Number(addOn.price)
        }));

        showCategories();
        showCategoryButtons();
        loadPopularDrinks();

    } catch (error) {
        console.error("Cashier menu error:", error);
        menuGrid.textContent = "Could not load the menu. Please refresh the page.";
        popularDrinks.textContent = "Popular drinks are unavailable right now.";
    }
}

// Create category buttons using the categories in the database
function showCategoryButtons() {
    menuGrid.replaceChildren();
    const categories = [...new Set(menuItems.map(item => item.category))];

    if (categories.length === 0) {
        menuGrid.textContent = "No drinks are available.";
        return;
    }

    categories.forEach(category => {
        const button = document.createElement("button");
        button.className = "category-button";
        button.textContent = category;
        button.addEventListener("click", () => showCategory(category));
        menuGrid.appendChild(button);
    });
}

// Load the three best-selling drinks from actual order history
async function loadPopularDrinks() {
    try {
        const response = await fetch("/api/cashier/popular");
        if (!response.ok) {
            throw new Error("Could not load popular drinks");
        }

        const popularData = await response.json();
        if (!Array.isArray(popularData)) {
            throw new Error("Unexpected popular drink data");
        }

        popularDrinks.replaceChildren();

        popularData.forEach(row => {
            const item = menuItems.find(item => item.id === Number(row.id));
            if (!item) return;

            const button = document.createElement("button");
            button.className = "drink-button";
            button.textContent = item.name;
            button.addEventListener("click", () => {
                currentCategory = item.category;
                showDrinkCustomization(item);
            });
            popularDrinks.appendChild(button);
        });

        if (popularDrinks.children.length === 0) {
            popularDrinks.textContent = "No popular drinks available.";
        }

    } catch (error) {
        console.error("Popular drinks error:", error);
        popularDrinks.textContent = "Popular drinks are unavailable right now.";
    }
}

// Show drinks from the selected category
function showCategory(category) {
    resetCustomization();
    currentCategory = category;
    menuTitle.textContent = category;
    menuGrid.style.display = "none";
    drinkGrid.style.display = "grid";
    customization.style.display = "none";
    backButton.style.display = "block";
    drinkGrid.replaceChildren();

    menuItems.filter(item => item.category === category).forEach(item => {
        const drink = document.createElement("button");
        drink.className = "menu-drink";

        const name = document.createElement("strong");
        name.textContent = item.name;

        const price = document.createElement("span");
        price.textContent = "$" + item.price.toFixed(2);

        drink.append(name, price);
        drink.addEventListener("click", () => showDrinkCustomization(item));
        drinkGrid.appendChild(drink);
    });
}

// Return to the category buttons
function showCategories() {
    resetCustomization();
    currentCategory = "";

    menuTitle.textContent = "Select a Category";
    menuGrid.style.display = "grid";
    drinkGrid.style.display = "none";
    customization.style.display = "none";
    backButton.style.display = "none";
}

// Reset editing when leaving the customization screen
function resetCustomization() {
    editingItem = null;
    selectedDrink = null;
    selectedSize = drinkSizes[0];
    selectedSweetness = 100;
    selectedTemperature = "Cold";
    selectedIce = 100;
    addToOrderButton.textContent = "Add to Order";
    backButton.textContent = "Back";
    updateCheckoutButton();
}

function isSeasonal(item) {
    return item.category === "Seasonal" || item.category === "Seasonal Drink";
}

// Open drink customization, with existing add-ons selected when editing
function showDrinkCustomization(item, orderItem = null) {
    if (checkoutInProgress) return;

    selectedDrink = item;
    editingItem = orderItem;
    selectedSize = drinkSizes.find(size => size.multiplier === (orderItem?.sizeMultiplier ?? 1)) ?? drinkSizes[0];
    selectedSweetness = isSeasonal(item) ? null : (orderItem?.sweetness ?? 100);
    selectedTemperature = orderItem?.temperature ?? "Cold";
    selectedIce = orderItem?.ice ?? 100;
    showSizeOptions();
    showSweetnessOptions();
    showTemperatureOptions();
    showIceOptions();
    menuTitle.textContent = editingItem ? "Edit Drink" : "Customize Drink";
    addToOrderButton.textContent = editingItem ? "Save Changes" : "Add to Order";
    backButton.textContent = editingItem ? "Cancel" : "Back";
    updateCheckoutButton();
    document.getElementById("drinkName").textContent = item.name;
    document.getElementById("basePrice").textContent = "Base Price: $" + item.price.toFixed(2);

    menuGrid.style.display = "none";
    drinkGrid.style.display = "none";
    customization.style.display = "block";
    backButton.style.display = "block";
    addonList.replaceChildren();

    let availableAddOns = addOns;

    // Preserve the Project 2 customization rules
    if (isSeasonal(item)) {
        availableAddOns = [];
    } else if (item.id === 20) {
        availableAddOns = addOns.filter(addOn => addOn.name !== "Grass Jelly");
    }

    if (availableAddOns.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No optional add-ons for this drink.";
        addonList.appendChild(message);
    }

    availableAddOns.forEach(addOn => {
        const row = document.createElement("div");
        row.className = "addon-option";

        const label = document.createElement("label");
        label.className = "addon-label";

        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = addOn.id;
        input.checked = editingItem !== null && editingItem.addOnIds.includes(addOn.id);

        const name = document.createElement("span");
        name.textContent = addOn.name;
        label.append(input, name);

        let portionIndex = 1;
        if (input.checked && editingItem.addOnAmounts) {
            const savedIndex = portions.findIndex(portion =>
                portion.multiplier === editingItem.addOnAmounts[addOn.id]
            );
            if (savedIndex !== -1) portionIndex = savedIndex;
        }

        const selector = document.createElement("div");
        selector.className = "portion-selector";

        const previous = document.createElement("button");
        previous.type = "button";
        previous.textContent = "‹";
        previous.setAttribute("aria-label", "Decrease " + addOn.name + " portion");

        const amount = document.createElement("span");
        amount.className = "portion-name";
        amount.setAttribute("aria-live", "polite");

        const next = document.createElement("button");
        next.type = "button";
        next.textContent = "›";
        next.setAttribute("aria-label", "Increase " + addOn.name + " portion");
        selector.append(previous, amount, next);

        const price = document.createElement("span");
        price.className = "addon-price";

        function refreshPortion() {
            const portion = portions[portionIndex];
            input.dataset.multiplier = portion.multiplier;
            amount.textContent = portion.name;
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
}

function showSizeOptions() {
    sizeOptions.replaceChildren();

    drinkSizes.forEach(size => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "size-button";
        button.textContent = size.label + (size.upchargeCents ? ` (+$${(size.upchargeCents / 100).toFixed(2)})` : "");
        button.setAttribute("aria-pressed", String(size === selectedSize));
        button.addEventListener("click", () => {
            if (checkoutInProgress) return;
            selectedSize = size;
            for (const option of sizeOptions.children) {
                option.setAttribute("aria-pressed", String(option === button));
            }
            updateCustomTotal();
        });
        sizeOptions.appendChild(button);
    });
}

// Choose the sweetness level for the order.
function showSweetnessOptions() {
    sweetnessOptions.replaceChildren();
    sweetnessSection.hidden = isSeasonal(selectedDrink);
    if (sweetnessSection.hidden) return;

    sweetnessLevels.forEach(level => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "sweetness-button";
        button.textContent = level + "%";
        button.setAttribute("aria-pressed", String(level === selectedSweetness));
        button.addEventListener("click", () => {
            if (checkoutInProgress) return;
            selectedSweetness = level;
            for (const option of sweetnessOptions.children) {
                option.setAttribute("aria-pressed", String(option === button));
            }
        });
        sweetnessOptions.appendChild(button);
    });
}

// Choose the temperature and ice level for the order.
function showTemperatureOptions() {
    temperatureOptions.replaceChildren();

    temperatures.forEach(temperature => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "temperature-button";
        button.textContent = temperature;
        button.setAttribute("aria-pressed", String(temperature === selectedTemperature));
        button.addEventListener("click", () => {
            if (checkoutInProgress) return;
            selectedTemperature = temperature;
            for (const option of temperatureOptions.children) {
                option.setAttribute("aria-pressed", String(option === button));
            }
            iceSection.hidden = selectedTemperature !== "Cold";
        });
        temperatureOptions.appendChild(button);
    });

    iceSection.hidden = selectedTemperature !== "Cold";
}

function showIceOptions() {
    iceOptions.replaceChildren();

    iceLevels.forEach(level => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "ice-button";
        button.textContent = level + "%";
        button.setAttribute("aria-pressed", String(level === selectedIce));
        button.addEventListener("click", () => {
            if (checkoutInProgress || selectedTemperature !== "Cold") return;
            selectedIce = level;
            for (const option of iceOptions.children) {
                option.setAttribute("aria-pressed", String(option === button));
            }
        });
        iceOptions.appendChild(button);
    });
}

// Get the selected add-ons
function getSelectedAddOns() {
    return Array.from(addonList.querySelectorAll("input:checked"))
        .map(input => {
            const addOn = addOns.find(addOn => addOn.id === Number(input.value));
            return addOn ? { ...addOn, multiplier: Number(input.dataset.multiplier) } : null;
        })
        .filter(Boolean);
}

// Calculate prices using cents to avoid floating-point rounding errors
function getDrinkTotal(drink, selectedAddOns) {
    let cents = Math.round(drink.price * 100) + selectedSize.upchargeCents;
    selectedAddOns.forEach(addOn => {
        cents += addOnPriceCents(addOn.price, addOn.multiplier);
    });
    return cents / 100;
}

// Update the customization price
function updateCustomTotal() {
    if (!selectedDrink) return;
    const total = getDrinkTotal(selectedDrink, getSelectedAddOns());
    const quantity = editingItem?.quantity ?? 1;
    const lineTotal = Math.round(total * 100) * quantity / 100;
    document.getElementById("customTotal").textContent =
        "Total: $" + lineTotal.toFixed(2) + (quantity > 1 ? " (" + quantity + " drinks)" : "");
}

// Add a new drink or save changes to an existing drink
const addToOrderButton = document.getElementById("addToOrderButton");
addToOrderButton.addEventListener("click", () => {
    if (!selectedDrink || checkoutInProgress || addToOrderButton.disabled) return;

    if (!editingItem && getOrderQuantity() >= maxOrderQuantity) {
        alert("An order can contain at most 100 drinks.");
        return;
    }

    const selectedAddOns = getSelectedAddOns();
    const total = getDrinkTotal(selectedDrink, selectedAddOns);

    const updatedItem = {
        id: selectedDrink.id,
        name: selectedDrink.name,
        sizeLabel: selectedSize.label,
        sizeMultiplier: selectedSize.multiplier,
        sweetness: selectedSweetness,
        temperature: selectedTemperature,
        ice: selectedTemperature === "Cold" ? selectedIce : null,
        quantity: editingItem?.quantity ?? 1,
        addOns: selectedAddOns.map(addOn => {
            const portion = portions.find(portion => portion.multiplier === addOn.multiplier);
            return addOn.name + " (" + portion.name + ")";
        }),
        addOnIds: selectedAddOns.map(addOn => addOn.id),
        addOnAmounts: Object.fromEntries(selectedAddOns.map(addOn => [addOn.id, addOn.multiplier])),
        total: total
    };

    if (editingItem !== null) {
        const index = currentOrder.indexOf(editingItem);
        if (index === -1) return;
        currentOrder[index] = updatedItem;
    } else {
        currentOrder.push(updatedItem);
    }

    showCategory(currentCategory);
    updateOrder();
});

// Edit the selected drink without adding another item
function editDrink(orderItem) {
    if (checkoutInProgress || !currentOrder.includes(orderItem)) return;

    const drink = menuItems.find(item => item.id === orderItem.id);
    if (!drink) return;

    currentCategory = drink.category;
    showDrinkCustomization(drink, orderItem);
}

// Count individual drinks, not just the rows in Current Order
function getOrderQuantity() {
    return currentOrder.reduce((sum, item) => sum + item.quantity, 0);
}

// Change the number of identical drinks using the quantity buttons
function changeQuantity(orderItem, amount) {
    if (checkoutInProgress || !currentOrder.includes(orderItem)) return;
    if (orderItem.quantity + amount < 1 || getOrderQuantity() + amount > maxOrderQuantity) return;

    orderItem.quantity += amount;
    updateOrder();
    if (editingItem === orderItem) updateCustomTotal();
}

// Remove the entire selected row from the current order
function removeDrink(orderItem) {
    if (checkoutInProgress) return;

    const index = currentOrder.indexOf(orderItem);
    if (index === -1) return;

    currentOrder.splice(index, 1);

    if (editingItem === orderItem) {
        showCategory(currentCategory);
    }

    updateOrder();
}

// Prevent checkout while saving an order or editing a drink
function updateCheckoutButton() {
    document.getElementById("checkoutButton").disabled =
        currentOrder.length === 0 || editingItem !== null || checkoutInProgress;
}

// Update the order display
function updateOrder() {
    orderList.replaceChildren();
    let totalCents = 0;

    if (currentOrder.length === 0) {
        const message = document.createElement("p");
        message.className = "empty-order";
        message.textContent = "No items in order yet.";
        orderList.appendChild(message);
    }

    currentOrder.forEach(item => {
        const lineTotalCents = Math.round(item.total * 100) * item.quantity;
        totalCents += lineTotalCents;

        const row = document.createElement("div");
        row.className = "order-item";

        const details = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = item.name;
        const size = document.createElement("small");
        size.textContent = "Size: " + (item.sizeLabel ?? "Medium");
        const toppings = document.createElement("small");
        toppings.textContent = item.addOns.length ? item.addOns.join(", ") : "No add-ons";
        details.append(name, size, toppings);
        if (item.sweetness !== null) {
            const sweetness = document.createElement("small");
            sweetness.textContent = "Sweetness: " + (item.sweetness ?? 100) + "%";
            details.appendChild(sweetness);
        }
        const temperature = document.createElement("small");
        temperature.textContent = "Temperature: " + (item.temperature ?? "Cold");
        details.appendChild(temperature);
        if ((item.temperature ?? "Cold") === "Cold") {
            const ice = document.createElement("small");
            ice.textContent = "Ice: " + (item.ice ?? 100) + "%";
            details.appendChild(ice);
        }

        const price = document.createElement("span");
        price.textContent = "$" + (lineTotalCents / 100).toFixed(2);

        const quantityControls = document.createElement("div");
        quantityControls.className = "quantity-controls";
        quantityControls.setAttribute("role", "group");
        quantityControls.setAttribute("aria-label", "Quantity for " + item.name);

        const decrease = document.createElement("button");
        decrease.type = "button";
        decrease.textContent = "−";
        decrease.setAttribute("aria-label", "Decrease quantity of " + item.name);
        decrease.disabled = checkoutInProgress || item.quantity <= 1;
        decrease.addEventListener("click", () => changeQuantity(item, -1));

        const quantity = document.createElement("span");
        quantity.className = "quantity-number";
        quantity.textContent = item.quantity;
        quantity.setAttribute("aria-live", "polite");

        const increase = document.createElement("button");
        increase.type = "button";
        increase.textContent = "+";
        increase.setAttribute("aria-label", "Increase quantity of " + item.name);
        increase.disabled = checkoutInProgress || getOrderQuantity() >= maxOrderQuantity;
        increase.addEventListener("click", () => changeQuantity(item, 1));

        quantityControls.append(decrease, quantity, increase);
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "edit-drink-button";
        editButton.textContent = "Edit Drink";
        editButton.disabled = checkoutInProgress;
        editButton.addEventListener("click", () => editDrink(item));

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-drink-button";
        removeButton.textContent = "\u00d7";
        removeButton.title = "Remove all copies of " + item.name;
        removeButton.setAttribute("aria-label", "Remove all copies of " + item.name);
        removeButton.disabled = checkoutInProgress;
        removeButton.addEventListener("click", () => removeDrink(item));

        const actions = document.createElement("div");
        actions.className = "order-item-actions";
        actions.append(editButton, removeButton);

        const itemRight = document.createElement("div");
        itemRight.className = "order-item-right";
        itemRight.append(price, quantityControls, actions);

        row.append(details, itemRight);
        orderList.appendChild(row);
    });

    document.getElementById("orderTotal").textContent = "$" + (totalCents / 100).toFixed(2);
    updateCheckoutButton();
}

// Back button
backButton.addEventListener("click", () => {
    if (customization.style.display === "block") {
        showCategory(currentCategory);
    } else {
        showCategories();
    }
});

// Submit cashier orders to the backend
document.getElementById("checkoutButton").addEventListener("click", async () => {
    if (currentOrder.length === 0 || editingItem !== null || checkoutInProgress) return;

    const button = document.getElementById("checkoutButton");
    const addButton = document.getElementById("addToOrderButton");

    checkoutInProgress = true;
    updateOrder();
    addButton.disabled = true;
    button.textContent = "Saving...";

    try {
        const response = await fetch("/api/cashier/orders", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                // Send each copy as a separate drink, matching the existing API.
                items: currentOrder.flatMap(item => Array.from({ length: item.quantity }, () => ({
                    id: item.id,
                    sizeMultiplier: item.sizeMultiplier,
                    sweetnessLevel: item.sweetness,
                    iceLevel: item.temperature === "Hot" ? 0 : item.ice,
                    temperature: item.temperature,
                    addOnIds: item.addOnIds,
                    addOnAmounts: item.addOnAmounts
                })))
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Could not save order");
        }

        // Only clear the order after the database confirms it was saved
        currentOrder = [];
        updateOrder();
        showCategories();

    } catch (error) {
        console.error("Cashier checkout error:", error);
        alert("Couldn't save order: " + error.message);

    } finally {
        button.textContent = "Checkout";
        checkoutInProgress = false;
        addButton.disabled = false;
        updateOrder();
    }
});

// Load the live menu on page load.
loadCashierMenu();
