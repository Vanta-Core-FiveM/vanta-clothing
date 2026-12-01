-- Store areas for when targeting is off (Config.UseTarget = false). Replaces the PolyZone dependency with
-- the two pieces client.lua uses: box zones and a combo zone that reports when the player walks in or out.
-- Box geometry matches PolyZone's: width on the local X axis, length on local Y, rotated by heading.

BoxZone = {}
ComboZone = {}

local rad, sin, cos = math.rad, math.sin, math.cos

function BoxZone:Create(center, length, width, options)
    options = options or {}
    local heading = rad(options.heading or 0.0)
    local c, s = cos(heading), sin(heading)
    local halfLength, halfWidth = length / 2, width / 2
    local minZ, maxZ = options.minZ, options.maxZ
    return {
        name = options.name,
        center = center,
        isPointInside = function(_, p)
            if (minZ and p.z < minZ) or (maxZ and p.z > maxZ) then return false end
            local dx, dy = p.x - center.x, p.y - center.y
            local x, y = dx * c + dy * s, -dx * s + dy * c
            return x >= -halfWidth and x <= halfWidth and y >= -halfLength and y <= halfLength
        end,
    }
end

--- A group of zones. onPlayerInOut(cb) calls cb(isInside, point, zone) when the player enters a zone, leaves
--- it, or moves straight from one zone into another.
function ComboZone:Create(zones, options)
    local combo = { zones = zones, name = options and options.name }

    function combo:insideZone(point)
        for i = 1, #self.zones do
            if self.zones[i]:isPointInside(point) then return self.zones[i] end
        end
        return nil
    end

    function combo:onPlayerInOut(cb, interval)
        CreateThread(function()
            local current = nil
            while true do
                local point = GetEntityCoords(PlayerPedId())
                local zone = self:insideZone(point)
                if zone ~= current then
                    if current then cb(false, point, current) end
                    if zone then cb(true, point, zone) end
                    current = zone
                end
                Wait(interval or 500)
            end
        end)
    end

    return combo
end
