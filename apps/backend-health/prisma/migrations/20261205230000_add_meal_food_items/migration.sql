ALTER TABLE "Ingredient"
ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'other';

CREATE TABLE IF NOT EXISTS "MealEntryFoodItem" (
  "id" TEXT NOT NULL,
  "mealEntryId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'other',
  "weightGrams" DOUBLE PRECISION NOT NULL,
  "confidence" DOUBLE PRECISION,
  "source" TEXT NOT NULL DEFAULT 'manual',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MealEntryFoodItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MealEntryFoodItem_mealEntryId_fkey"
    FOREIGN KEY ("mealEntryId") REFERENCES "MealEntry"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "MealEntryFoodItem_mealEntryId_idx"
ON "MealEntryFoodItem"("mealEntryId");

CREATE INDEX IF NOT EXISTS "MealEntryFoodItem_category_idx"
ON "MealEntryFoodItem"("category");

UPDATE "Ingredient" SET "category" = 'poultry'
WHERE "name" IN ('Pechuga de pollo cocida', 'Muslo de pollo cocido');

UPDATE "Ingredient" SET "category" = 'meat'
WHERE "name" IN ('Carne vacuna magra cocida', 'Carne picada 90/10 cocida', 'Lomo de cerdo cocido', 'Jamón cocido');

UPDATE "Ingredient" SET "category" = 'fish_seafood'
WHERE "name" IN ('Atún al agua escurrido', 'Salmón cocido', 'Merluza cocida');

UPDATE "Ingredient" SET "category" = 'egg'
WHERE "name" IN ('Huevo entero', 'Claras de huevo');

UPDATE "Ingredient" SET "category" = 'dairy'
WHERE "name" IN ('Queso fresco magro', 'Yogur griego natural descremado', 'Leche entera', 'Leche descremada');

UPDATE "Ingredient" SET "category" = 'legume'
WHERE "name" IN ('Lentejas cocidas', 'Garbanzos cocidos', 'Porotos negros cocidos', 'Tofu firme');

UPDATE "Ingredient" SET "category" = 'grain'
WHERE "name" IN ('Arroz blanco cocido', 'Arroz integral cocido', 'Pasta cocida', 'Pan integral', 'Pan blanco', 'Avena en hojuelas', 'Quinoa cocida', 'Tortilla de trigo', 'Pan rallado');

UPDATE "Ingredient" SET "category" = 'fruit'
WHERE "name" IN ('Banana', 'Manzana', 'Naranja', 'Frutillas', 'Palta');

UPDATE "Ingredient" SET "category" = 'vegetable'
WHERE "name" IN ('Tomate', 'Lechuga', 'Brócoli cocido', 'Zanahoria', 'Cebolla', 'Morrón rojo', 'Espinaca', 'Pepino');

UPDATE "Ingredient" SET "category" = 'nuts_seeds'
WHERE "name" IN ('Almendras', 'Nueces');

UPDATE "Ingredient" SET "category" = 'oil_fat'
WHERE "name" IN ('Aceite de oliva', 'Mantequilla de maní');

UPDATE "Ingredient" SET "category" = 'sweet'
WHERE "name" IN ('Miel', 'Azúcar', 'Chocolate negro 70%');
