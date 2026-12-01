local Core = exports['vanta-core']:GetCoreObject({ 'Functions' })
local resourceName = GetCurrentResourceName()

-- Create playerskins and player_outfits if they don't exist (waits for Vanta Core's own database setup)
CreateThread(function()
    local ok, err = exports['vanta-core']:ExecuteSqlFile(resourceName, 'vanta-clothing.sql')
    if not ok then print(('^1[%s] could not create tables: %s^0'):format(resourceName, tostring(err))) end
end)

-- Saved skins and outfits come from the client, so they are checked here. The old version stored any
-- model (any ped, not just player models) and any amount of data, with no limit on outfits.
local MAX_SKIN_BYTES = Config.MaxSkinBytes or 32768
local MAX_OUTFITS = Config.MaxOutfits or 30
local MAX_OUTFIT_NAME = 50

local allowedModels = {}
for _, list in ipairs({ Config.ManPlayerModels, Config.WomanPlayerModels }) do
    for _, name in pairs(list or {}) do allowedModels[joaat(name)] = true end
end

local function unsigned(hash) return hash < 0 and hash + 4294967296 or hash end
local allowedUnsigned = {}
for hash in pairs(allowedModels) do allowedUnsigned[unsigned(hash)] = true end

--- The model hash, as the client sent it, if players may save it; otherwise nil. Hashes are compared
--- without sign because natives and joaat don't always agree on it.
local function validModel(model)
    local hash = type(model) == 'string' and joaat(model) or math.tointeger(tonumber(model))
    if not hash or not allowedUnsigned[unsigned(hash)] then return nil end
    return hash
end

--- Skin data as a JSON string if it is a reasonable size and decodes to a table, otherwise nil.
local function validSkin(skin)
    if type(skin) == 'table' then skin = json.encode(skin) end
    if type(skin) ~= 'string' or #skin == 0 or #skin > MAX_SKIN_BYTES then return nil end
    local ok, decoded = pcall(json.decode, skin)
    if not ok or type(decoded) ~= 'table' then return nil end
    return skin
end

local function getCitizenId(src)
    local Player = Core.Functions.GetPlayer(src)
    return Player and Player.PlayerData.citizenid
end

local function sendOutfits(src, citizenid)
    local result = MySQL.query.await('SELECT * FROM player_outfits WHERE citizenid = ?', { citizenid })
    TriggerClientEvent('vanta-clothing:client:reloadOutfits', src, result and result[1] and result or nil)
end

RegisterClothingEvent('vanta-clothing:saveSkin', function(model, skin)
    local src = source
    local citizenid = getCitizenId(src)
    if not citizenid then return end -- crashed before for players without a character loaded
    model, skin = validModel(model), validSkin(skin)
    if not model or not skin then return end
    -- One transaction: a delete followed by a separate insert could leave a player with no skin
    MySQL.transaction({
        { query = 'DELETE FROM playerskins WHERE citizenid = ?', values = { citizenid } },
        { query = 'INSERT INTO playerskins (citizenid, model, skin, active) VALUES (?, ?, ?, 1)', values = { citizenid, model, skin } },
    })
end)

RegisterClothingEvent('vanta-clothing:loadPlayerSkin', function()
    local src = source
    local citizenid = getCitizenId(src)
    if not citizenid then return end
    local result = MySQL.single.await('SELECT model, skin FROM playerskins WHERE citizenid = ? AND active = 1', { citizenid })
    if result then
        TriggerClientEvent('vanta-clothing:loadSkin', src, false, result.model, result.skin)
    else
        TriggerClientEvent('vanta-clothing:loadSkin', src, true)
    end
end)

RegisterClothingEvent('vanta-clothing:saveOutfit', function(outfitName, model, skinData)
    local src = source
    local citizenid = getCitizenId(src)
    if not citizenid then return end
    if type(outfitName) ~= 'string' then return end
    outfitName = outfitName:gsub('[%c<>]', ''):match('^%s*(.-)%s*$')
    if outfitName == '' or utf8.len(outfitName) == nil or utf8.len(outfitName) > MAX_OUTFIT_NAME then return end
    model, skinData = validModel(model), validSkin(skinData)
    if not model or not skinData then return end

    local count = MySQL.scalar.await('SELECT COUNT(*) FROM player_outfits WHERE citizenid = ?', { citizenid }) or 0
    if count >= MAX_OUTFITS then
        return TriggerClientEvent('Vanta:Notify', src, Lang:t('notify.error_tooManyOutfits', { max = MAX_OUTFITS }), 'error')
    end

    -- Unique per character; the old id came from about 89,000 random values and could collide
    local outfitId = ('outfit-%s-%d-%d'):format(citizenid, os.time(), math.random(100000, 999999))
    MySQL.insert.await('INSERT INTO player_outfits (citizenid, outfitname, model, skin, outfitId) VALUES (?, ?, ?, ?, ?)', {
        citizenid, outfitName, model, skinData, outfitId,
    })
    sendOutfits(src, citizenid)
end)

RegisterClothingEvent('vanta-clothing:server:removeOutfit', function(outfitName, outfitId)
    local src = source
    local citizenid = getCitizenId(src)
    if not citizenid or type(outfitId) ~= 'string' then return end
    MySQL.query.await('DELETE FROM player_outfits WHERE citizenid = ? AND outfitname = ? AND outfitId = ?', { citizenid, tostring(outfitName), outfitId })
    sendOutfits(src, citizenid)
end)

Core.Functions.CreateCallback('vanta-clothing:server:getOutfits', function(source, cb)
    local citizenid = getCitizenId(source)
    if not citizenid then return cb({}) end
    local result = MySQL.query.await('SELECT * FROM player_outfits WHERE citizenid = ?', { citizenid }) or {}
    for i = 1, #result do
        result[i].skin = json.decode(result[i].skin)
    end
    cb(result) -- answered twice before when the player had outfits
end)
