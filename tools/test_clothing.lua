-- Tests vanta-clothing's server checks and its store zones with stock Lua 5.4, fake natives and a fake
-- database. Usage (from the repo root): lua tools/test_clothing.lua
local failures, passes = 0, 0
local realPrint = print
local function check(name, cond, detail)
    if cond then passes = passes + 1 else failures = failures + 1; realPrint('FAIL ' .. name .. (detail ~= nil and (': ' .. tostring(detail)) or '')) end
end
print = function() end

-- GTA's model hash (Jenkins one-at-a-time, lowercase), unsigned
function joaat(s)
    local h = 0
    s = s:lower()
    for i = 1, #s do
        h = (h + s:byte(i)) & 0xffffffff
        h = (h + (h << 10)) & 0xffffffff
        h = h ~ (h >> 6)
    end
    h = (h + (h << 3)) & 0xffffffff
    h = h ~ (h >> 11)
    h = (h + (h << 15)) & 0xffffffff
    return h
end
local function signed(h) return h >= 0x80000000 and h - 0x100000000 or h end

function vector3(x, y, z) return { x = x, y = y, z = z } end
function vector4(x, y, z, w) return { x = x, y = y, z = z, w = w } end
function GetConvar(_, default) return default end
function GetResourceState(name) return name == 'vanta-target' and 'started' or 'missing' end
function GetCurrentResourceName() return 'vanta-clothing' end
local threads = {}
function CreateThread(fn) threads[#threads + 1] = coroutine.create(fn) end
Wait = coroutine.yield
local function stepThreads() for _, t in ipairs(threads) do if coroutine.status(t) ~= 'dead' then assert(coroutine.resume(t)) end end end

local handlers, sent = {}, {}
function RegisterNetEvent(name, fn) handlers[name] = fn end
function TriggerClientEvent(name, target, ...) sent[#sent + 1] = { name = name, target = target, args = { ... } } end
json = {
    encode = function(t) return '{"encoded":true}' end,
    decode = function(s) if s:sub(1, 1) == '{' then return {} end error('bad json') end,
}
Lang = { t = function(_, key) return key end }

local db = { transactions = {}, inserts = {}, outfitCount = 0 }
MySQL = {
    transaction = function(queries) db.transactions[#db.transactions + 1] = queries end,
    insert = { await = function(_, params) db.inserts[#db.inserts + 1] = params; return 1 end },
    scalar = { await = function() return db.outfitCount end },
    single = { await = function() return nil end },
    query = { await = function() return {} end },
}

local players, callbacks = {}, {}
local Core = {
    Functions = {
        GetPlayer = function(src) return players[src] end,
        CreateCallback = function(name, fn) callbacks[name] = fn end,
    },
    Config = { Compat = { QBCore = true } },
}
exports = setmetatable({}, { __index = function() return {
    GetCoreObject = function() return Core end,
    ExecuteSqlFile = function() return true end,
} end })

for _, f in ipairs({ 'shared/vanta.lua', 'config.lua', 'server.lua', 'zones.lua' }) do
    local file = assert(io.open(f, 'rb')); local src = file:read('a'); file:close()
    assert(load(src, '@' .. f, 't'))()
end

local male = joaat('mp_m_freemode_01')
local function save(src, model, skin)
    db.transactions = {}
    source = src
    handlers['vanta-clothing:saveSkin'](model, skin)
    return #db.transactions
end

-- ── saving skins ──
check('no character: nothing saved', save(1, male, '{}') == 0)
players[1] = { PlayerData = { citizenid = 'ABC123' } }
check('valid skin saved', save(1, male, '{}') == 1)
check('saved as one delete+insert transaction', #db.transactions[1] == 2 and db.transactions[1][1].query:find('^DELETE') and db.transactions[1][2].query:find('^INSERT'))
check('signed hash accepted', save(1, signed(male), '{}') == 1)
check('model name accepted', save(1, 'mp_f_freemode_01', '{}') == 1)
check('non-player model refused', save(1, joaat('a_c_chimp'), '{}') == 0)
check('nonsense model refused', save(1, { 1 }, '{}') == 0)
check('huge skin refused', save(1, male, '{' .. string.rep('x', 40000) .. '}') == 0)
check('non-JSON skin refused', save(1, male, 'not json') == 0)
check('empty skin refused', save(1, male, '') == 0)

-- ── outfits ──
local function saveOutfit(name)
    db.inserts, sent = {}, {}
    source = 1
    handlers['vanta-clothing:saveOutfit'](name, male, '{}')
    return #db.inserts
end
check('outfit saved', saveOutfit('Work clothes') == 1)
check('outfit id is unique per character', db.inserts[1] and db.inserts[1][5]:find('^outfit%-ABC123%-'))
check('markup stripped from outfit name', saveOutfit('<b>Nice</b>') == 1 and db.inserts[1][2] == 'bNice/b')
check('empty outfit name refused', saveOutfit('   ') == 0)
check('51-character outfit name refused', saveOutfit(string.rep('a', 51)) == 0)
check('non-string outfit name refused', saveOutfit({ 'x' }) == 0)
db.outfitCount = 30
check('outfit limit enforced', saveOutfit('One too many') == 0 and sent[1] and sent[1].name == 'Vanta:Notify')
db.outfitCount = 0

local answers = 0
callbacks['vanta-clothing:server:getOutfits'](1, function() answers = answers + 1 end)
check('getOutfits answers once', answers == 1, answers)
answers = 0
callbacks['vanta-clothing:server:getOutfits'](99, function(r) answers = answers + 1; check('getOutfits without character answers empty', next(r) == nil) end)
check('getOutfits without character answers', answers == 1)

-- ── old event names still work ──
check('qb-clothing: name registered', handlers['qb-clothing:saveSkin'] == handlers['vanta-clothing:saveSkin'])
check('qb-clothes: name registered', handlers['qb-clothes:loadPlayerSkin'] == handlers['vanta-clothing:loadPlayerSkin'])

-- ── store zones (used when targeting is off) ──
local box = BoxZone:Create(vector3(0, 0, 10), 4, 2, { name = 'shop', minZ = 8, maxZ = 12 })
check('box inside', box:isPointInside(vector3(0.9, 1.9, 10)))
check('box outside width', not box:isPointInside(vector3(1.1, 0, 10)))
check('box outside height', not box:isPointInside(vector3(0, 0, 12.5)))
local turned = BoxZone:Create(vector3(0, 0, 0), 4, 2, { heading = 90 })
check('rotated box: length now along X', turned:isPointInside(vector3(1.9, 0, 0)) and not turned:isPointInside(vector3(0, 1.9, 0)))

local playerPos = vector3(100, 100, 10)
function PlayerPedId() return 1 end
function GetEntityCoords() return playerPos end
local events = {}
local combo = ComboZone:Create({ box, BoxZone:Create(vector3(2, 0, 10), 2, 2, { name = 'next', minZ = 8, maxZ = 12 }) }, { name = 'combo' })
combo:onPlayerInOut(function(inside, _, zone) events[#events + 1] = (inside and 'in:' or 'out:') .. zone.name end)
stepThreads()
check('outside: no event', #events == 0)
playerPos = vector3(0, 0, 10); stepThreads()
check('walk in', events[1] == 'in:shop')
stepThreads()
check('standing still: no repeat', #events == 1)
playerPos = vector3(2.5, 0, 10); stepThreads()
check('walk into the next zone', events[2] == 'out:shop' and events[3] == 'in:next', table.concat(events, ','))
playerPos = vector3(50, 0, 10); stepThreads()
check('walk out', events[4] == 'out:next')

print = realPrint
print(('%d passed, %d failed'):format(passes, failures))
os.exit(failures == 0 and 0 or 1)
