BEGIN;

INSERT INTO Inventory (IngredientID, IngredientName, Category, Quantity, Unit) VALUES
    (43, 'Bamboo Charcoal Powder', 'Flavor', 5000, 'g'),
    (44, 'Ice Cream', 'Topping', 10000, 'g'),
    (45, 'Bottled Water', 'Bottled Drink', 500, 'each'),
    (46, 'Popcorn Chicken', 'Food', 8000, 'g');

INSERT INTO MenuItem (MenuItemID, Category, MenuItemName, IngredientList, Price) VALUES
    (27, 'Milk Tea', 'Bamboo Charcoal Milk Tea', 'Black tea, bamboo charcoal powder, non-dairy creamer, milk, sugar syrup', 6.25),
    (28, 'Water', 'Water', 'Bottled water', 1.50),
    (29, 'Food', 'Popcorn Chicken', 'Crispy popcorn chicken', 5.99);

INSERT INTO AddOn (AddOnsID, IngredientID, Name, Price) VALUES
    (9, 44, 'Ice Cream', 1.00);

INSERT INTO Recipe (MenuItemID, InventoryID, InventoryItem, AmountUsed, Unit, UsageType)
SELECT 27, InventoryID, InventoryItem, AmountUsed, Unit, UsageType
FROM Recipe
WHERE MenuItemID = 1 AND UsageType IN ('Base', 'Sweetness');

INSERT INTO Recipe (MenuItemID, InventoryID, InventoryItem, AmountUsed, Unit, UsageType) VALUES
    (27, 43, 'Bamboo Charcoal Powder', 4, 'g', 'Base'),
    (28, 45, 'Bottled Water', 1, 'each', 'Base'),
    (29, 46, 'Popcorn Chicken', 150, 'g', 'Base');

INSERT INTO Recipe (MenuItemID, InventoryID, InventoryItem, AmountUsed, Unit, UsageType)
SELECT seasonal.MenuItemID, r.InventoryID, r.InventoryItem, r.AmountUsed, r.Unit, r.UsageType
FROM Recipe r
CROSS JOIN (VALUES (25), (26)) AS seasonal(MenuItemID)
WHERE r.MenuItemID = 24 AND r.UsageType = 'Optional';

INSERT INTO Recipe (MenuItemID, InventoryID, InventoryItem, AmountUsed, Unit, UsageType)
SELECT MenuItemID, 44, 'Ice Cream', 60, 'g', 'Optional'
FROM MenuItem
WHERE Category IN ('Milk Tea', 'Fruit Tea', 'Coffee', 'Smoothie', 'Seasonal');

COMMIT;
