-- Shared setup: QBCore-compatible event names.

local coreConfig = exports['vanta-core']:GetCoreObject({ 'Config' }).Config
local qbCompat = coreConfig.Compat and coreConfig.Compat.QBCore

--- Registers a net event under its vanta-clothing name and, while Vanta Core's QBCore compatibility is on,
--- under the old names too. qb-clothing used two prefixes (qb-clothing: and qb-clothes:) and other
--- resources trigger both, so both are registered. Handlers registered directly keep `source` intact.
--- @param name string
--- @param handler function
function RegisterClothingEvent(name, handler)
    RegisterNetEvent(name, handler)
    if qbCompat then
        local suffix = name:match('^vanta%-clothing:(.+)$')
        if suffix then
            RegisterNetEvent('qb-clothing:' .. suffix, handler)
            RegisterNetEvent('qb-clothes:' .. suffix, handler)
        end
    end
end
