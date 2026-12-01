fx_version 'cerulean'
game 'gta5'
lua54 'yes'
name 'vanta-clothing'
author 'Vanta Core'
description 'Character creator, clothing and barber shops, and outfits for Vanta Core. Forked from qb-clothing.'
version '1.0.0'
repository 'https://github.com/Vanta-Core-FiveM/vanta-clothing'

-- Lets resources that use exports['qb-clothing'] or depend on qb-clothing run with this one instead.
provide 'qb-clothing'

ui_page 'html/index.html'

shared_scripts {
    '@vanta-core/shared/locale.lua',
    'locales/en.lua',
    'locales/*.lua',
    'shared/vanta.lua',
    'config.lua'
}

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'server.lua'
}

client_scripts {
    'zones.lua',
    'client.lua'
}

files {
    'html/index.html',
    'html/style.css',
    'html/reset.css',
    'html/script.js',
    'html/vanta.css',
    'html/icons.js'
}

dependency 'vanta-core'
