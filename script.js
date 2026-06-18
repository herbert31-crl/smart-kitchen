document.addEventListener('DOMContentLoaded', () => {
    // --- ESTADO DE LA APLICACIÓN (PERSISTENCIA LOCAL) ---
    let pantry = JSON.parse(localStorage.getItem('pantry')) || [];
    let recipes = JSON.parse(localStorage.getItem('recipes')) || [];
    let weeklyMenu = JSON.parse(localStorage.getItem('weeklyMenu')) || {
        Lunes: null, Martes: null, Miércoles: null, Jueves: null, Viernes: null
    };
    let activeRecipeToAssign = null;

    const pantryForm = document.getElementById('pantry-form');
    const pantryList = document.getElementById('pantry-list');
    const recipesContainer = document.getElementById('recipes-container');
    const shoppingList = document.getElementById('shopping-list');

    function saveState() {
        localStorage.setItem('pantry', JSON.stringify(pantry));
        localStorage.setItem('recipes', JSON.stringify(recipes));
        localStorage.setItem('weeklyMenu', JSON.stringify(weeklyMenu));
    }

    // --- CONTROL DE LA DESPENSA ---
    pantryForm.addEventListener('submit', (e) => {
        e.preventDefault();
        // Guardamos todo en minúsculas y limpio de espacios extra
        const name = document.getElementById('pantry-item-name').value.trim().toLowerCase();
        const qty = parseFloat(document.getElementById('pantry-item-qty').value);
        const unit = document.getElementById('pantry-item-unit').value.toLowerCase();

        const existingIndex = pantry.findIndex(item => item.name === name && item.unit === unit);
        if (existingIndex > -1) {
            pantry[existingIndex].qty += qty;
        } else {
            pantry.push({ name, qty, unit });
        }
        
        pantryForm.reset();
        saveState();
        renderPantry();
    });

    function renderPantry() {
        pantryList.innerHTML = '';
        pantry.forEach((item, index) => {
            const li = document.createElement('li');
            li.className = 'pantry-item';
            li.innerHTML = `
                <span><strong>${item.name.toUpperCase()}</strong></span>
                <span>${item.qty} ${item.unit} <button class="btn-delete" data-index="${index}" style="background:none; border:none; color:red; margin-left:10px; cursor:pointer;">✕</button></span>
            `;
            pantryList.appendChild(li);
        });
    }

    pantryList.addEventListener('click', (e) => {
        if(e.target.classList.contains('btn-delete')) {
            const idx = e.target.getAttribute('data-index');
            pantry.splice(idx, 1);
            saveState();
            renderPantry();
        }
    });

    // --- PARSER SEMÁNTICO TOLERANTE ---
    document.getElementById('btn-save-recipe').addEventListener('click', () => {
        const title = document.getElementById('recipe-title').value.trim();
        const rawIngredients = document.getElementById('recipe-ingredients').value.split('\n');
        
        if (!title || rawIngredients.length === 0 || rawIngredients[0] === "") {
            alert("Por favor introduce un título e ingredientes.");
            return;
        }

        const parsedIngredients = [];
        // Unidades comunes para detectar en el texto
        const validUnits = ['g', 'kg', 'ml', 'l', 'uds', 'cucharadita', 'cucharaditas', 'cucharada', 'cucharadas', 'lámina', 'láminas', 'taza', 'tazas'];

        rawIngredients.forEach(line => {
            let cleanLine = line.trim().toLowerCase();
            if (!cleanLine) return;

            // Caso A: Condimentos "al gusto" o líneas sin números (ej: Aceite de oliva)
            if (cleanLine.includes('al gusto') || !/\d/.test(cleanLine)) {
                let name = cleanLine.replace('al gusto', '').replace(/\s+/g, ' ').trim();
                parsedIngredients.push({ qty: 0, unit: 'al gusto', name: name });
                return;
            }

            // Caso B: Ingredientes con cantidades numéricas
            const numMatch = cleanLine.match(/^([0-9.,]+)/);
            if (!numMatch) return;

            let qty = parseFloat(numMatch[1].replace(',', '.'));
            let textAfterNum = cleanLine.substring(numMatch[0].length).trim();

            // Quitar la palabra "de" si aparece justo después del número (ej: "400 g de salsa" -> "g de salsa")
            if(textAfterNum.startsWith('de ')) {
                textAfterNum = textAfterNum.substring(3).trim();
            }

            let words = textAfterNum.split(/\s+/);
            let unit = 'uds'; // Por defecto si no hay unidad métrica clara
            let name = textAfterNum;

            if (words.length > 0 && validUnits.includes(words[0])) {
                unit = words[0];
                // Si después de la unidad hay un "de", lo removemos (ej: "g de salsa de tomate" -> "salsa de tomate")
                if(words[1] === 'de') {
                    name = words.slice(2).join(' ');
                } else {
                    name = words.slice(1).join(' ');
                }
            }

            parsedIngredients.push({ qty, unit, name: name.trim() });
        });

        recipes.push({ title, ingredients: parsedIngredients });
        document.getElementById('recipe-title').value = '';
        document.getElementById('recipe-ingredients').value = '';
        
        saveState();
        renderRecipes();
    });

    function renderRecipes() {
        recipesContainer.innerHTML = '';
        recipes.forEach((recipe, index) => {
            const div = document.createElement('div');
            div.className = 'recipe-chip';
            div.innerText = recipe.title;
            div.addEventListener('click', () => selectRecipeForMenu(index));
            recipesContainer.appendChild(div);
        });
    }

    function selectRecipeForMenu(index) {
        activeRecipeToAssign = recipes[index];
        alert(`Receta "${activeRecipeToAssign.title}" seleccionada. Haz clic en un día.`);
    }

    document.querySelectorAll('.day-card').forEach(card => {
        const slot = card.querySelector('.drop-slot');
        const day = card.getAttribute('data-day');

        if(weeklyMenu[day]) {
            slot.innerText = weeklyMenu[day].title;
        }

        slot.addEventListener('click', () => {
            if (activeRecipeToAssign) {
                weeklyMenu[day] = activeRecipeToAssign;
                slot.innerText = activeRecipeToAssign.title;
                activeRecipeToAssign = null;
                saveState();
            } else {
                weeklyMenu[day] = null;
                slot.innerText = 'Vacío';
                saveState();
            }
        });
    });

    // --- NUEVO ALGORITMO DE COINCIDENCIA FLEXIBLE (ALTO RENDIMIENTO) ---
    document.getElementById('btn-calculate-shop').addEventListener('click', () => {
        const requiredIngredients = [];

        // 1. Consolidar todas las recetas del menú en una lista plana
        Object.keys(weeklyMenu).forEach(day => {
            const recipe = weeklyMenu[day];
            if (recipe) {
                recipe.ingredients.forEach(ing => {
                    if (ing.qty === 0) return; // Saltarse "al gusto" para la matemática

                    // Buscar si ya agregamos este ingrediente exacto en nuestra lista de necesidades semanales
                    const existing = requiredIngredients.find(r => r.name === ing.name && r.unit === ing.unit);
                    if (existing) {
                        existing.qty += ing.qty;
                    } else {
                        requiredIngredients.push({ qty: ing.qty, unit: ing.unit, name: ing.name });
                    }
                });
            }
        });

        shoppingList.innerHTML = '';
        let missingCount = 0;

        // 2. Cruzar necesidades contra la despensa usando Coincidencia Difusa (Fuzzy Match)
        requiredIngredients.forEach(req => {
            // Buscaremos en la despensa si hay alguna coincidencia inteligente
            // Ej: Si req.name es "pimiento rojo picado" y en despensa hay "pimiento rojo", se vinculan.
            // Ej: Si req.name es "salsa de tomate" y en despensa hay "400 g de salsa de tomate", se vinculan.
            const matchingPantryItem = pantry.find(pItem => {
                const sameUnit = pItem.unit === req.unit;
                const textMatch = pItem.name.includes(req.name) || req.name.includes(pItem.name);
                return sameUnit && textMatch;
            });

            const currentStock = matchingPantryItem ? matchingPantryItem.qty : 0;

            if (currentStock < req.qty) {
                missingCount++;
                const amountToBuy = (req.qty - currentStock).toFixed(1);
                
                const li = document.createElement('li');
                li.className = 'shop-item';
                li.innerHTML = `
                    <span>❌ <strong>${req.name.toUpperCase()}</strong></span>
                    <span>Faltan: ${amountToBuy} ${req.unit} (Tienes: ${currentStock} / Necesitas: ${req.qty})</span>
                `;
                shoppingList.appendChild(li);
            }
        });

        // 3. Imprimir informativos para elementos sin medidas líquidas o sólidas exactas
        Object.keys(weeklyMenu).forEach(day => {
            const recipe = weeklyMenu[day];
            if (recipe) {
                recipe.ingredients.forEach(ing => {
                    if (ing.qty === 0 || ing.unit === 'al gusto') {
                        const liInfo = document.createElement('li');
                        liInfo.className = 'shop-item';
                        liInfo.style.borderLeftColor = 'var(--primary)';
                        liInfo.style.background = '#f0fdf4';
                        liInfo.innerHTML = `<span>ℹ️ <strong>${ing.name.toUpperCase()}</strong></span> <span>Revisar existencias en casa</span>`;
                        shoppingList.appendChild(liInfo);
                    }
                });
            }
        });

        if (missingCount === 0 && shoppingList.children.length === 0) {
            shoppingList.innerHTML = '<p class="empty-notice" style="color:var(--success);">🎉 ¡Despensa completa para los menús asignados!</p>';
        }
    });

    renderPantry();
    renderRecipes();
});