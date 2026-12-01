// vanta-clothing NUI. Plain DOM + fetch (no jQuery). The message actions, callback names and payloads are the
// same as the original qb-clothing page; only the look changed.
var QBClothing = {};

var selectedTab = ".characterTab";
var lastCategory = "character";
var selectedCam = null;
var hasTracker = false;
var canChange = true;
var translations = {};

var clothingCategorys = [];

// Opened in a normal browser (no FiveM) => preview mode with sample data, see the bottom of this file.
var isPreview = typeof window.GetParentResourceName === 'undefined';

// ── Small helpers ───────────────────────────────────────────────────────

function qs(selector, root) { return (root || document).querySelector(selector); }
function qsa(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

// Iterates arrays (index, value) and objects (key, value) like $.each; ignores null/undefined.
function each(obj, fn) {
    if (obj == null) return;
    if (Array.isArray(obj)) {
        for (var i = 0; i < obj.length; i++) fn(i, obj[i]);
    } else {
        Object.keys(obj).forEach(function(key) { fn(key, obj[key]); });
    }
}

function setVal(input, value) {
    if (!input) return;
    input.value = value == null ? '' : value;
    if (input.type === 'range') updateSliderFill(input);
}

function attrSelector(name, value) {
    return '[' + name + '="' + String(value).replace(/["\\]/g, '\\$&') + '"]';
}

// POST to the Lua side: https://<resource>/<callback> with the same JSON bodies as before.
// Resolves with the parsed response (or raw text); never rejects.
function post(callback, data) {
    if (isPreview) return Promise.resolve(Preview.respond(callback, data));
    return fetch('https://' + GetParentResourceName() + '/' + callback, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: data === undefined ? '{}' : JSON.stringify(data),
    }).then(function(res) {
        return res.text();
    }).then(function(text) {
        try { return JSON.parse(text); } catch (e) { return text; }
    }).catch(function() {
        return undefined;
    });
}

// Show/hide with a short CSS transition (replaces jQuery fadeIn/fadeOut/animate).
function reveal(el, display) {
    if (!el) return;
    clearTimeout(el._hideTimer);
    el.style.display = display || 'block';
    void el.offsetWidth; // let the browser apply display before the transition starts
    el.classList.add('is-open');
}

function conceal(el, ms) {
    if (!el) return;
    clearTimeout(el._hideTimer);
    el.classList.remove('is-open');
    el._hideTimer = setTimeout(function() { el.style.display = 'none'; }, ms == null ? 200 : ms);
}

function resolveTab(tab) {
    if (!tab) return [];
    return typeof tab === 'string' ? qsa(tab) : [tab];
}

function optionOf(el) { return el.closest('.clothing-menu-option'); }
function categoryOf(el) { var o = optionOf(el); return o ? o.getAttribute('data-type') : undefined; }
function stepperInput(btn) { var s = btn.closest('.cm-stepper'); return s ? qs('input', s) : null; }
function stepperHeader(btn, kind) { var s = btn.closest('.cm-stepper'); return s ? qs('[data-headertype="' + kind + '-header"]', s) : null; }

function setCurrentModel(model) {
    if (model == null || model === '') return;
    var el = document.getElementById('current-model');
    if (el) el.textContent = model;
}

function setTitle(text) {
    var el = qs('.cm-title');
    if (el && text != null) el.textContent = text;
}

var menuIcons = {
    character: 'face',
    hair: 'scissors',
    clothing: 'shirt',
    accessoires: 'glasses',
    roomOutfits: 'hanger',
    myOutfits: 'bookmark',
};

function updateSliderFill(input) {
    var min = parseFloat(input.min) || 0;
    var max = parseFloat(input.max) || 1;
    var pct = ((parseFloat(input.value) - min) / (max - min)) * 100;
    input.style.setProperty('--fill', (isNaN(pct) ? 50 : Math.max(0, Math.min(100, pct))) + '%');
}

// ── Category tabs ───────────────────────────────────────────────────────

function hideAllContainers() {
    ['roomOutfits', 'myOutfits', 'character', 'clothing', 'hair', 'accessoires'].forEach(function(name) {
        qsa('.clothing-menu-' + name + '-container').forEach(function(el) { el.style.display = 'none'; });
    });
}

function showContainer(category, display) {
    qsa('.clothing-menu-' + category + '-container').forEach(function(el) { el.style.display = display; });
}

document.addEventListener('click', function(e) {
    var btn = e.target.closest('.clothing-menu-header-btn');
    if (!btn) return;
    var category = btn.getAttribute('data-category');

    resolveTab(selectedTab).forEach(function(el) { el.classList.remove('selected'); });
    btn.classList.add('selected');
    showContainer(lastCategory, 'none');

    lastCategory = category;
    selectedTab = btn;

    showContainer(category, 'block');
    setTitle(btn.getAttribute('data-label'));
    var scroller = qs('.cm-scroll');
    if (scroller) scroller.scrollTop = 0;
});

// ── Item / texture steppers ─────────────────────────────────────────────

QBClothing.ResetItemTexture = function(obj, category) {
    var option = optionOf(obj);
    var itemTexture = option ? qs('input[data-type="texture"]', option) : null;
    if (clothingCategorys[category] === undefined) return;
    var defaultTextureValue = clothingCategorys[category].defaultTexture;
    setVal(itemTexture, defaultTextureValue);

    post('updateSkin', {
        clothingType: category,
        articleNumber: defaultTextureValue,
        type: "texture",
    });
};

function selectPed(inputElem, newValue) {
    setVal(inputElem, newValue);
    post('setCurrentPed', { ped: newValue }).then(setCurrentModel);
    canChange = true;
    QBClothing.ResetValues();
}

function postSkin(clothingCategory, articleNumber, buttonType) {
    post('updateSkin', {
        clothingType: clothingCategory,
        articleNumber: articleNumber,
        type: buttonType,
    });
}

// "+" button
function stepUp(btn) {
    var clothingCategory = categoryOf(btn);
    var buttonType = btn.getAttribute('data-type');
    var inputElem = stepperInput(btn);
    var newValue = parseFloat(inputElem.value) + 1;

    if (!canChange) return;

    if (hasTracker && clothingCategory == "accessory") {
        post('TrackerError');
        return;
    }

    if (clothingCategory == "model") {
        selectPed(inputElem, newValue);
    } else if (clothingCategory == "hair") {
        setVal(inputElem, newValue);
        postSkin(clothingCategory, newValue, buttonType);
        if (buttonType == "item") {
            QBClothing.ResetItemTexture(btn, clothingCategory);
        }
    } else if (buttonType == "item") {
        var itemHeader = stepperHeader(btn, 'item');
        var buttonMax = itemHeader ? itemHeader.dataset.maxItem : undefined;
        if (clothingCategory == "accessory" && newValue == 13) {
            setVal(inputElem, 14);
            postSkin(clothingCategory, 14, buttonType);
        } else if (newValue <= parseInt(buttonMax)) {
            setVal(inputElem, newValue);
            postSkin(clothingCategory, newValue, buttonType);
        }
        QBClothing.ResetItemTexture(btn, clothingCategory);
    } else {
        var textureHeader = stepperHeader(btn, 'texture');
        var textureMax = textureHeader ? textureHeader.dataset.maxTexture : undefined;
        if (newValue <= parseInt(textureMax)) {
            setVal(inputElem, newValue);
            postSkin(clothingCategory, newValue, buttonType);
        }
    }
}

// "-" button (newValue = value - 1) and the parent-mixer sliders (newValue = slider value) share this logic,
// exactly as the original page did.
function stepDown(el, inputElem, newValue) {
    var clothingCategory = categoryOf(el);
    var buttonType = el.getAttribute('data-type');

    if (!canChange) return;

    if (hasTracker && clothingCategory == "accessory") {
        post('TrackerError');
        return;
    }

    if (clothingCategory == "model") {
        if (newValue != 0) {
            selectPed(inputElem, newValue);
        }
        return;
    }

    var defaults = clothingCategorys[clothingCategory] || {};
    if (buttonType == "item") {
        if (newValue >= defaults.defaultItem) {
            if (clothingCategory == "accessory" && newValue == 13) {
                setVal(inputElem, 12);
                postSkin(clothingCategory, 12, buttonType);
            } else {
                setVal(inputElem, newValue);
                postSkin(clothingCategory, newValue, buttonType);
            }
        }
        QBClothing.ResetItemTexture(el, clothingCategory);
    } else {
        if (newValue >= defaults.defaultTexture) {
            if (clothingCategory == "accessory" && newValue == 13) {
                setVal(inputElem, 12);
                postSkin(clothingCategory, 12, buttonType);
            } else {
                setVal(inputElem, newValue);
                postSkin(clothingCategory, newValue, buttonType);
            }
        }
    }
}

document.addEventListener('click', function(e) {
    var right = e.target.closest('.clothing-menu-option-item-right');
    if (right) {
        e.preventDefault();
        stepUp(right);
        return;
    }
    var left = e.target.closest('.clothing-menu-option-item-left');
    if (left) {
        e.preventDefault();
        var inputElem = stepperInput(left);
        stepDown(left, inputElem, parseFloat(inputElem.value) - 1);
    }
});

document.addEventListener('input', function(e) {
    var slider = e.target.closest && e.target.closest('.clothing-menu-option-item-slider');
    if (!slider) return;
    updateSliderFill(slider);
    stepDown(slider, slider, parseFloat(slider.value));
});

var changingCat = null;

function ChangeUp() {
    if (!changingCat) return;
    var clothingCategory = categoryOf(changingCat);
    var inputVal = parseFloat(changingCat.value);

    if (clothingCategory == "accessory" && inputVal + 1 == 13) {
        changingCat.value = 14 - 1;
    }
}

function ChangeDown() {
    if (!changingCat) return;
    var clothingCategory = categoryOf(changingCat);
    var inputVal = parseFloat(changingCat.value);

    if (clothingCategory == "accessory" && inputVal - 1 == 13) {
        changingCat.value = 12 + 1;
    }
}

// Typing a number (or releasing a slider) sends updateSkinOnInput
document.addEventListener('change', function(e) {
    var el = e.target.closest && e.target.closest('.item-number');
    if (!el) return;
    var clothingCategory = categoryOf(el);
    var buttonType = el.getAttribute('data-type');
    var inputVal = el.value;

    changingCat = el;

    if (hasTracker && clothingCategory == "accessory") {
        post('TrackerError');
        el.value = 13;
        return;
    }
    if (clothingCategory == "accessory" && inputVal == 13) {
        el.value = 12;
        return;
    }
    post('updateSkinOnInput', {
        clothingType: clothingCategory,
        articleNumber: parseFloat(inputVal),
        type: buttonType,
    });
});

// ── Camera presets ──────────────────────────────────────────────────────

document.addEventListener('click', function(e) {
    var btn = e.target.closest('.clothing-menu-header-camera-btn');
    if (!btn) return;
    e.preventDefault();

    var camValue = parseFloat(btn.getAttribute('data-value'));

    if (selectedCam == null) {
        btn.classList.add("selected-cam");
        post('setupCam', { value: camValue });
        selectedCam = btn;
    } else if (selectedCam == btn) {
        selectedCam.classList.remove("selected-cam");
        post('setupCam', { value: 0 });
        selectedCam = null;
    } else {
        selectedCam.classList.remove("selected-cam");
        btn.classList.add("selected-cam");
        post('setupCam', { value: camValue });
        selectedCam = btn;
    }
});

// ── Rotation ────────────────────────────────────────────────────────────

document.addEventListener('keydown', function(e) {
    switch (e.keyCode) {
        case 68: // D
            post('rotateRight');
            break;
        case 65: // A
            post('rotateLeft');
            break;
        case 38: // UP
            ChangeUp();
            break;
        case 40: // DOWN
            ChangeDown();
            break;
    }
});

// On-screen hold-to-rotate: sends the same rotateLeft / rotateRight callbacks as holding A / D.
var rotateTimer = null;
var rotateBtn = null;

function stopRotate() {
    clearInterval(rotateTimer);
    rotateTimer = null;
    if (rotateBtn) rotateBtn.classList.remove('is-held');
    rotateBtn = null;
}

document.addEventListener('pointerdown', function(e) {
    var btn = e.target.closest('.cm-rotate-btn');
    if (!btn || e.button !== 0) return;
    e.preventDefault();
    stopRotate();
    var callback = btn.getAttribute('data-rotate') === 'left' ? 'rotateLeft' : 'rotateRight';
    rotateBtn = btn;
    btn.classList.add('is-held');
    post(callback);
    rotateTimer = setInterval(function() { post(callback); }, 33);
});
['pointerup', 'pointercancel'].forEach(function(type) { document.addEventListener(type, stopRotate); });
document.addEventListener('pointerout', function(e) {
    if (rotateBtn && e.target.closest && e.target.closest('.cm-rotate-btn') === rotateBtn && !rotateBtn.contains(e.relatedTarget)) stopRotate();
});
window.addEventListener('blur', stopRotate);

// Legacy rotate buttons (.change-camera-button[data-rotation]) still post rotateCam if any are added.
document.addEventListener('click', function(e) {
    var btn = e.target.closest('.change-camera-button');
    if (!btn) return;
    e.preventDefault();
    post('rotateCam', { type: btn.getAttribute('data-rotation') });
});

QBClothing.ToggleChange = function(bool) {
    canChange = bool;
};

// ── Messages from client.lua ────────────────────────────────────────────

window.addEventListener('message', function(event) {
    var data = event.data || {};
    if (data.translations != undefined) {
        translations = data.translations;
        translate();
    }
    switch (data.action) {
        case "open":
            QBClothing.Open(data);
            break;
        case "close":
            QBClothing.Close();
            break;
        case "updateMax":
            QBClothing.SetMaxValues(data.maxValues);
            break;
        case "reloadMyOutfits":
            QBClothing.ReloadOutfits(data.outfits);
            break;
        case "toggleChange":
            QBClothing.ToggleChange(data.allow);
            break;
        case "ResetValues":
            QBClothing.ResetValues();
            break;
    }
});

// ── Outfit lists ────────────────────────────────────────────────────────

function outfitCard(name, iconName) {
    var card = document.createElement('div');
    card.className = 'clothing-menu-option v-card cm-outfit';
    card.innerHTML = '<span class="v-avatar">' + icon(iconName) + '</span><span class="cm-outfit__name"></span>';
    qs('.cm-outfit__name', card).textContent = name == null ? '' : name;
    return card;
}

function myOutfitCard(index, outfit) {
    var card = outfitCard(outfit.outfitname, 'bookmark');
    card.setAttribute('data-myOutfit', index + 1);
    card.insertAdjacentHTML('beforeend',
        '<button type="button" class="clothing-menu-myOutfit-option-button v-btn v-btn--primary"><span data-tkey="select">Select</span></button>' +
        '<button type="button" class="clothing-menu-myOutfit-option-button-remove v-btn v-btn--danger cm-icon-btn">' + icon('trash') + '<span class="cm-sr" data-tkey="delete">Delete</span></button>');
    card._myOutfitData = outfit;
    return card;
}

function roomOutfitCard(index, outfit) {
    var card = outfitCard(outfit.outfitLabel, 'hanger');
    card.setAttribute('data-outfit', index + 1);
    card.insertAdjacentHTML('beforeend',
        '<button type="button" class="clothing-menu-outfit-option-button v-btn v-btn--primary"><span data-tkey="select">Select</span></button>');
    card._outfitData = outfit;
    return card;
}

QBClothing.ReloadOutfits = function(outfits) {
    var container = qs(".clothing-menu-myOutfits-container");
    container.innerHTML = "";
    each(outfits, function(index, outfit) {
        container.appendChild(myOutfitCard(index, outfit));
    });
    translate();
};

document.addEventListener('click', function(e) {
    var btn = e.target.closest('.clothing-menu-outfit-option-button');
    if (btn) {
        e.preventDefault();
        var oData = optionOf(btn)._outfitData;
        post('selectOutfit', {
            outfitData: oData.outfitData,
            outfitName: oData.outfitLabel,
        });
        return;
    }

    btn = e.target.closest('.clothing-menu-myOutfit-option-button');
    if (btn) {
        e.preventDefault();
        var outfitData = optionOf(btn)._myOutfitData;
        post('selectOutfit', {
            outfitData: outfitData.skin,
            outfitName: outfitData.outfitname,
            outfitId: outfitData.outfitId,
        });
        return;
    }

    btn = e.target.closest('.clothing-menu-myOutfit-option-button-remove');
    if (btn) {
        e.preventDefault();
        var removeData = optionOf(btn)._myOutfitData;
        post('removeOutfit', {
            outfitData: removeData.skin,
            outfitName: removeData.outfitname,
            outfitId: removeData.outfitId,
        });
    }
});

// ── Confirm / cancel ────────────────────────────────────────────────────

document.addEventListener('click', function(e) {
    var btn = e.target.closest('#save-menu, #cancel-menu, #save-outfit, #save-outfit-save, #cancel-outfit-save');
    if (!btn) return;
    e.preventDefault();
    var menu = qs('.clothing-menu-container');
    var dialog = qs('.clothing-menu-save-outfit-name');

    switch (btn.id) {
        case 'save-menu':
            QBClothing.Close();
            post('saveClothing');
            break;
        case 'cancel-menu':
            QBClothing.Close();
            post('resetOutfit');
            break;
        case 'save-outfit':
            conceal(menu);
            reveal(dialog, 'grid');
            setTimeout(function() { var input = document.getElementById('outfit-name'); if (input) input.focus(); }, 60);
            break;
        case 'save-outfit-save':
            reveal(menu, 'grid');
            conceal(dialog, 150);
            post('saveOutfit', {
                outfitName: document.getElementById('outfit-name').value,
            });
            break;
        case 'cancel-outfit-save':
            reveal(menu, 'grid');
            conceal(dialog, 150);
            break;
    }
});

// ── Open / close / values ───────────────────────────────────────────────

QBClothing.SetCurrentValues = function(clothingValues) {
    var menu = qs('.clothing-menu-container');
    each(clothingValues, function(i, item) {
        var itemCats = qsa(attrSelector('data-type', i), menu);

        if (i == "facemix") { // special case: range sliders
            setVal(document.getElementById('shapeMix'), item.shapeMix);
            setVal(document.getElementById('skinMix'), item.skinMix);
        } else {
            itemCats.forEach(function(cat) {
                qsa('input[data-type="item"]', cat).forEach(function(input) { setVal(input, item.item); });
                qsa('input[data-type="texture"]', cat).forEach(function(input) { setVal(input, item.texture); });
            });
        }
    });
};

QBClothing.Open = function(data) {
    clothingCategorys = data.currentClothing;
    hasTracker = !!data.hasTracker;

    reveal(qs(".change-camera-buttons"), 'flex');

    hideAllContainers();
    reveal(qs(".clothing-menu-container"), 'grid');
    QBClothing.SetMaxValues(data.maxValues);
    var header = qs(".clothing-menu-header");
    header.innerHTML = "";
    QBClothing.SetCurrentValues(data.currentClothing);
    var roomList = qs(".clothing-menu-roomOutfits-container");
    var myList = qs(".clothing-menu-myOutfits-container");
    roomList.innerHTML = "";
    myList.innerHTML = "";

    each(data.menus, function(i, menu) {
        var tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'clothing-menu-header-btn ' + menu.menu + 'Tab';
        tab.setAttribute('data-category', menu.menu);
        tab.setAttribute('data-label', menu.label == null ? '' : menu.label);
        tab.innerHTML = icon(menuIcons[menu.menu] || 'box') + '<span></span>';
        qs('span', tab).textContent = menu.label == null ? '' : menu.label;
        header.appendChild(tab);

        if (menu.selected) {
            tab.classList.add('selected');
            showContainer(menu.menu, 'block');
            setTitle(menu.label);

            if (menu.label == "Clothing") {
                qsa('#faceoption, div[data-type="face"], div[data-type="face2"], div[data-type="facemix"], div[data-type="model"]')
                    .forEach(function(el) { el.style.display = 'none'; });
            } else {
                qsa('#faceoption').forEach(function(el) { el.style.display = 'block'; });
            }

            selectedTab = "." + menu.menu + "Tab";
            lastCategory = menu.menu;
        }

        if (menu.menu == "roomOutfits") {
            each(menu.outfits, function(index, outfit) {
                roomList.appendChild(roomOutfitCard(index, outfit));
            });
        }

        if (menu.menu == "myOutfits") {
            each(menu.outfits, function(index, outfit) {
                myList.appendChild(myOutfitCard(index, outfit));
            });
        }
    });

    translate();
    var scroller = qs('.cm-scroll');
    if (scroller) scroller.scrollTop = 0;
};

QBClothing.Close = function() {
    post('close');
    stopRotate();
    conceal(qs(".change-camera-buttons"), 150);
    hideAllContainers();
    qs(".clothing-menu-header").innerHTML = "";

    if (selectedCam) selectedCam.classList.remove('selected-cam');
    resolveTab(selectedTab).forEach(function(el) { el.classList.remove("selected"); });
    selectedCam = null;
    selectedTab = null;
    lastCategory = null;
    conceal(qs(".clothing-menu-container"));
};

var maxContainers = {
    character: '.clothing-menu-character-container',
    clothing: '.clothing-menu-clothing-container',
    hair: '.clothing-menu-hair-container',
    accessoires: '.clothing-menu-accessoires-container',
};

QBClothing.SetMaxValues = function(maxValues) {
    each(maxValues, function(i, cat) {
        if (!cat || !maxContainers[cat.type]) return;
        var container = qs(maxContainers[cat.type]);
        if (!container) return;

        qsa(attrSelector('data-type', i), container).forEach(function(option) {
            var max = maxValues[i];

            qsa('[data-headertype="item-header"]', option).forEach(function(header) {
                if (max.item !== undefined) header.dataset.maxItem = max.item;
                var label = qs('.cm-max', header);
                if (label) label.textContent = max.item == null ? '' : max.item;
            });
            qsa('[data-headertype="texture-header"]', option).forEach(function(header) {
                if (max.texture !== undefined) header.dataset.maxTexture = max.texture;
                var label = qs('.cm-max', header);
                if (label) label.textContent = max.texture == null ? '' : max.texture;
            });
            qsa('input[data-type="item"]', option).forEach(function(input) {
                if (max.item != null) input.setAttribute('max', max.item);
                input.setAttribute('min', -1);
            });
            qsa('input[data-type="texture"]', option).forEach(function(input) {
                if (max.texture != null) input.setAttribute('max', max.texture);
                input.setAttribute('min', -1);
            });
        });
    });
};

QBClothing.ResetValues = function() {
    var menu = qs('.clothing-menu-container');
    each(clothingCategorys, function(i, cat) {
        qsa(attrSelector('data-type', i), menu).forEach(function(itemCat) {
            qsa('input[data-type="item"]', itemCat).forEach(function(input) { setVal(input, cat.defaultItem); });
            qsa('input[data-type="texture"]', itemCat).forEach(function(input) { setVal(input, cat.defaultTexture); });
        });
    });
};

// ── Translations (data-tkey) ────────────────────────────────────────────

function translatePhrase(phrase, old) {
    return translations[phrase] || old;
}

function translate() {
    for (var item in translations) {
        var nodes;
        try { nodes = qsa('.container ' + attrSelector('data-tkey', item)); } catch (e) { continue; }
        nodes.forEach(function(node) {
            node.textContent = translatePhrase(item, node.textContent);
        });
    }
}

// ── Icons + scaling ─────────────────────────────────────────────────────

qsa('[data-icon]').forEach(function(el) { el.innerHTML = icon(el.getAttribute('data-icon')); });
qsa('.clothing-menu-option-item-slider').forEach(updateSliderFill);

// Laid out for 1920x1080 and zoomed to the real screen height (same idea as vanta-hud's fit()).
var rootEl = qs('.cm-root');
function fit() {
    var zoom = window.innerHeight / 1080;
    rootEl.style.zoom = zoom;
    rootEl.style.width = (window.innerWidth / zoom) + 'px';
    rootEl.style.setProperty('--zoom', zoom);
}
window.addEventListener('resize', fit);
fit();

// ── Browser preview (only when not running inside FiveM) ────────────────

var Preview = {
    models: ['mp_m_freemode_01', 'mp_f_freemode_01', 'a_m_y_hipster_01', 'a_f_y_hipster_02', 'a_m_m_business_01', 'a_f_y_business_01'],
    outfits: [
        { outfitname: 'Night out', outfitId: 1, skin: { hat: { item: -1, texture: 0 } } },
        { outfitname: 'Work clothes', outfitId: 2, skin: { pants: { item: 12, texture: 0 } } },
        { outfitname: 'Weekend', outfitId: 3, skin: { shoes: { item: 7, texture: 2 } } },
    ],
    respond: function(callback, data) {
        console.info('[vanta-clothing preview] POST ' + callback, data === undefined ? '' : data);
        switch (callback) {
            case 'setCurrentPed':
                return Preview.models[(data.ped - 1) % Preview.models.length] || Preview.models[0];
            case 'saveOutfit':
                Preview.outfits.push({ outfitname: data.outfitName || 'Outfit', outfitId: Date.now(), skin: {} });
                Preview.send({ action: 'reloadMyOutfits', outfits: Preview.outfits.slice() });
                return 'ok';
            case 'removeOutfit':
                Preview.outfits = Preview.outfits.filter(function(o) { return o.outfitId !== data.outfitId; });
                Preview.send({ action: 'reloadMyOutfits', outfits: Preview.outfits.slice() });
                return 'ok';
            case 'close':
                var bar = qs('.cm-preview-bar');
                if (bar) bar.style.display = 'flex';
                return 'ok';
        }
        return 'ok';
    },
    send: function(data) {
        window.dispatchEvent(new MessageEvent('message', { data: data }));
    },
    maxValues: function() {
        var max = {};
        var set = function(type, keys, item, texture) {
            keys.forEach(function(k) { max[k] = { type: type, item: item, texture: texture }; });
        };
        set('clothing', ['arms'], 196, 0);
        set('clothing', ['t-shirt'], 188, 11);
        set('clothing', ['torso2'], 392, 25);
        set('clothing', ['pants'], 158, 15);
        set('clothing', ['shoes'], 112, 15);
        set('clothing', ['vest'], 56, 5);
        set('clothing', ['accessory'], 170, 3);
        set('clothing', ['decals'], 123, 0);
        set('clothing', ['bag'], 100, 9);
        set('hair', ['hair'], 76, 45);
        set('hair', ['eyebrows', 'beard', 'lipstick', 'makeup', 'blush'], 33, 63);
        set('hair', ['ageing'], 14, 10);
        set('hair', ['eye_color'], 31, 0);
        set('hair', ['moles'], 17, 10);
        set('character', ['face', 'face2'], 45, 15);
        max.facemix = { type: 'character', shapeMix: 10, skinMix: 10 };
        set('character', ['eye_opening', 'jaw_bone_width', 'jaw_bone_back_lenght', 'lips_thickness', 'cheek_1', 'cheek_2', 'cheek_3',
            'eyebrown_high', 'eyebrown_forward', 'nose_0', 'nose_1', 'nose_2', 'nose_3', 'nose_4', 'nose_5', 'chimp_bone_lowering',
            'chimp_bone_lenght', 'chimp_bone_width', 'chimp_hole', 'neck_thikness'], 30, 0);
        set('accessoires', ['mask'], 205, 4);
        set('accessoires', ['hat'], 180, 7);
        set('accessoires', ['glass'], 41, 9);
        set('accessoires', ['ear'], 40, 2);
        set('accessoires', ['watch'], 39, 4);
        set('accessoires', ['bracelet'], 14, 0);
        return max;
    },
    currentClothing: function() {
        var d = function(item, texture, defaultItem, defaultTexture) {
            return { item: item, texture: texture, defaultItem: defaultItem, defaultTexture: defaultTexture };
        };
        var c = {
            face: d(21, 4, 0, 0), face2: d(12, 2, 0, 0),
            facemix: { skinMix: 0.35, shapeMix: 0.6, defaultSkinMix: 0.0, defaultShapeMix: 0.0 },
            pants: d(24, 0, 0, 0), hair: d(19, 3, 0, 0), eyebrows: d(4, 1, -1, 1), beard: d(-1, 1, -1, 1),
            blush: d(-1, 1, -1, 1), lipstick: d(-1, 1, -1, 1), makeup: d(-1, 1, -1, 1), ageing: d(-1, 0, -1, 0),
            arms: d(4, 0, 0, 0), 't-shirt': d(15, 0, 1, 0), torso2: d(111, 3, 0, 0), vest: d(0, 0, 0, 0), bag: d(0, 0, 0, 0),
            shoes: d(10, 0, 1, 0), mask: d(0, 0, 0, 0), hat: d(-1, 0, -1, 0), glass: d(5, 1, 0, 0), ear: d(-1, 0, -1, 0),
            watch: d(-1, 0, -1, 0), bracelet: d(-1, 0, -1, 0), accessory: d(0, 0, 0, 0), decals: d(0, 0, 0, 0),
            eye_color: d(3, 0, -1, 0), moles: d(0, 0, -1, 0),
        };
        ['nose_0', 'nose_1', 'nose_2', 'nose_3', 'nose_4', 'nose_5', 'cheek_1', 'cheek_2', 'cheek_3', 'eye_opening', 'lips_thickness',
            'jaw_bone_width', 'eyebrown_high', 'eyebrown_forward', 'jaw_bone_back_lenght', 'chimp_bone_lowering', 'chimp_bone_lenght',
            'chimp_bone_width', 'chimp_hole', 'neck_thikness'].forEach(function(k) { c[k] = d(0, 0, 0, 0); });
        return c;
    },
    open: function() {
        var bar = qs('.cm-preview-bar');
        if (bar) bar.style.display = 'none';
        Preview.send({ action: 'updateMax', maxValues: Preview.maxValues() });
        Preview.send({
            action: 'open',
            menus: [
                { menu: 'character', label: 'Features', selected: true },
                { menu: 'hair', label: 'Hair', selected: false },
                { menu: 'clothing', label: 'Clothing', selected: false },
                { menu: 'accessoires', label: 'Accessories', selected: false },
                { menu: 'roomOutfits', label: 'Presets', selected: false, outfits: [
                    { outfitLabel: 'Patrol uniform', outfitData: { pants: { item: 24, texture: 0 } } },
                    { outfitLabel: 'Detective', outfitData: { torso2: { item: 111, texture: 3 } } },
                    { outfitLabel: 'Tactical', outfitData: { vest: { item: 12, texture: 0 } } },
                ] },
                { menu: 'myOutfits', label: 'My Outfits', selected: false, outfits: Preview.outfits.slice() },
            ],
            currentClothing: Preview.currentClothing(),
            hasTracker: false,
            translations: { btn_confirm: 'Confirm', btn_cancel: 'Cancel', btn_saveOutfit: 'Save Outfit', outfit_name: 'Outfit Name', select: 'Select', delete: 'Delete' },
        });
    },
    start: function() {
        document.documentElement.classList.add('is-preview');
        var ped = document.createElement('div');
        ped.className = 'cm-preview-ped';
        ped.textContent = 'Character';
        rootEl.insertBefore(ped, rootEl.firstChild);

        var bar = document.createElement('div');
        bar.className = 'cm-preview-bar v-panel';
        bar.style.display = 'none';
        bar.innerHTML = '<span>Preview: menu closed</span><button type="button" class="v-btn">Reopen</button>';
        qs('button', bar).addEventListener('click', Preview.open);
        rootEl.appendChild(bar);

        Preview.open();
    },
};

if (isPreview) Preview.start();

// Accent colour: in game, ask the resource for Config.UI.Accent from vanta-core
if (typeof window.GetParentResourceName === 'function') {
    fetch('https://' + GetParentResourceName() + '/vantaAccent', { method: 'POST', body: '{}' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
            if (d && typeof d.accent === 'string' && /^#[0-9a-f]{3,8}$/i.test(d.accent)) {
                document.documentElement.style.setProperty('--v-accent', d.accent);
            }
        })
        .catch(function () { /* keep the default accent */ });
}
