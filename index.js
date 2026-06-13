require('dotenv').config();

const fs = require('fs');
const cron = require('node-cron');

const {
    Client,
    GatewayIntentBits,
    SlashCommandBuilder,
    REST,
    Routes,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    PermissionFlagsBits,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

const commands = [
    new SlashCommandBuilder()
        .setName('kalkulator')
        .setDescription('Wysyła kalkulator walut'),

    new SlashCommandBuilder()
        .setName('ustawraport')
        .setDescription('Ustawia aktualny kanał jako kanał raportów LC'),

    new SlashCommandBuilder()
        .setName('testraport')
        .setDescription('Wysyła testowy raport LC'),

    new SlashCommandBuilder()
        .setName('powitania')
        .setDescription('Ustawia kanał powitań')
        .addAttachmentOption(option =>
            option.setName('banner')
                .setDescription('Banner powitania')
                .setRequired(true)
        ),

    new SlashCommandBuilder()
        .setName('panel')
        .setDescription('Wysyła panel ticketów')
        .addAttachmentOption(option =>
            option.setName('banner')
                .setDescription('Dodaj banner ticketów')
                .setRequired(false)
        ),

    new SlashCommandBuilder()
        .setName('weryfikacja')
        .setDescription('Wysyła panel weryfikacji')
        .addAttachmentOption(option =>
            option.setName('banner')
                .setDescription('Dodaj banner weryfikacji')
                .setRequired(true)
        ),

    new SlashCommandBuilder()
        .setName('regulamin')
        .setDescription('Wysyła panel regulaminu')
        .addStringOption(option =>
            option.setName('link')
                .setDescription('Link do regulaminu')
                .setRequired(true)
        )
        .addAttachmentOption(option =>
            option.setName('banner')
                .setDescription('Obrazek regulaminu')
                .setRequired(true)
        ),

    new SlashCommandBuilder()
        .setName('legitcheck')
        .setDescription('Legit check')
        .addStringOption(option =>
            option.setName('kwota')
                .setDescription('Kwota')
                .setRequired(true)
                .addChoices(
                    { name: '10 zł', value: '10 zł' },
                    { name: '20 zł', value: '20 zł' },
                    { name: '50 zł', value: '50 zł' },
                    { name: '100 zł', value: '100 zł' }
                ))
        .addStringOption(option =>
            option.setName('metoda')
                .setDescription('Metoda płatności')
                .setRequired(true)
                .addChoices(
                    { name: 'BLIK', value: 'BLIK' },
                    { name: 'PSC', value: 'PSC' }
                ))
        .addStringOption(option =>
            option.setName('tryb')
                .setDescription('Tryb')
                .setRequired(true)
                .addChoices(
                    { name: 'ana-lf', value: 'ana-lf' },
                    { name: 'strychamc', value: 'strychamc' }
                )),

    new SlashCommandBuilder()
        .setName('legitka')
        .setDescription('Dodaje legitkę')
        .addStringOption(option =>
            option.setName('kwota')
                .setDescription('Kwota')
                .setRequired(true)
                .addChoices(
                    { name: '10 zł', value: '10 zł' },
                    { name: '20 zł', value: '20 zł' },
                    { name: '50 zł', value: '50 zł' },
                    { name: '100 zł', value: '100 zł' }
                ))
        .addStringOption(option =>
            option.setName('metoda')
                .setDescription('Metoda płatności')
                .setRequired(true)
                .addChoices(
                    { name: 'BLIK', value: 'BLIK' },
                    { name: 'PSC', value: 'PSC' }
                ))
        .addStringOption(option =>
            option.setName('tryb')
                .setDescription('Tryb')
                .setRequired(true)
                .addChoices(
                    { name: 'ana-lf', value: 'ana-lf' },
                    { name: 'strychamc', value: 'strychamc' }
                ))
        .addAttachmentOption(option =>
            option.setName('ss')
                .setDescription('Wklej screen transakcji')
                .setRequired(true)
        )
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

function readJson(file, fallback) {
    if (!fs.existsSync(file)) return fallback;

    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
        return fallback;
    }
}

function writeJson(file, data) {
    fs.writeFileSync(file, JSON.stringify(data, null, 4));
}

function getNextLegitNumber() {
    const file = './legit-counter.json';
    const data = readJson(file, { count: 0 });

    data.count += 1;
    writeJson(file, data);

    return data.count;
}

function saveWelcomeSettings(channelId, bannerUrl) {
    writeJson('./welcome-settings.json', {
        channelId,
        bannerUrl
    });
}

function getWelcomeSettings() {
    return readJson('./welcome-settings.json', null);
}

function saveReportChannel(channelId) {
    writeJson('./report-settings.json', {
        channelId
    });
}

function getReportChannel() {
    const settings = readJson('./report-settings.json', null);
    return settings ? settings.channelId : null;
}

function getLegitStats() {
    return readJson('./legit-stats.json', {
        totalCount: 0,
        totalAmount: 0,
        dailyCount: 0,
        dailyAmount: 0
    });
}

function saveLegitStats(stats) {
    writeJson('./legit-stats.json', stats);
}

function addLegitTransaction(kwota) {
    const stats = getLegitStats();
    const amount = parseInt(kwota.replace(/\D/g, ''));

    stats.totalCount += 1;
    stats.totalAmount += amount;
    stats.dailyCount += 1;
    stats.dailyAmount += amount;

    saveLegitStats(stats);
}

async function sendLcReport(guild, resetDaily = true) {
    const channelId = getReportChannel();

    if (!channelId) return false;

    const channel = guild.channels.cache.get(channelId);

    if (!channel) return false;

    const stats = getLegitStats();

    const embed = new EmbedBuilder()
        .setColor(0x4b465f)
        .setTitle('📊 HORUS SHOP • RAPORT LC')
        .setDescription(
            `**Raport dzienny:**\n` +
            `• Legit checki dzisiaj: **${stats.dailyCount}**\n` +
            `• Kwota dzisiaj: **${stats.dailyAmount} zł**\n\n` +
            `**Łącznie:**\n` +
            `• Wszystkie legit checki: **${stats.totalCount}**\n` +
            `• Łączna kwota transakcji: **${stats.totalAmount} zł**`
        )
        .setTimestamp();

    await channel.send({ embeds: [embed] });

    if (resetDaily) {
        stats.dailyCount = 0;
        stats.dailyAmount = 0;
        saveLegitStats(stats);
    }

    return true;
}

(async () => {
    try {
        console.log('Rejestrowanie komend...');

        await rest.put(
            Routes.applicationGuildCommands(
                process.env.CLIENT_ID,
                process.env.GUILD_ID
            ),
            { body: commands }
        );

        console.log('Komendy dodane!');
    } catch (error) {
        console.error(error);
    }
})();

client.once('ready', () => {
    console.log(`Bot działa jako ${client.user.tag}`);

    cron.schedule('0 0 * * *', async () => {
        const guild = client.guilds.cache.get(process.env.GUILD_ID);
        if (!guild) return;

        await sendLcReport(guild, true);
    }, {
        timezone: 'Europe/Warsaw'
    });
});

client.on('guildMemberAdd', async member => {
    const settings = getWelcomeSettings();
    if (!settings) return;

    const channel = member.guild.channels.cache.get(settings.channelId);
    if (!channel) return;

    const embed = new EmbedBuilder()
        .setColor(0x4b465f)
        .setTitle('👋 Witamy w HORUS SHOP!')
        .setDescription(
            `Witaj ${member}!\n\n` +
            `Miło Cię widzieć na naszym serwerze.\n` +
            `Zapoznaj się z regulaminem i otwórz ticket, jeśli potrzebujesz pomocy.`
        )
        .setImage(settings.bannerUrl);

    await channel.send({
        content: `Witaj ${member} w **Horus Shop**!`,
        embeds: [embed]
    });
});

client.on('interactionCreate', async interaction => {
    if (interaction.isModalSubmit()) {
        if (
            interaction.customId === 'calculator_modal_ana-lf' ||
            interaction.customId === 'calculator_modal_strychamc'
        ) {
            const amountRaw = interaction.fields.getTextInputValue('amount');
            const amount = parseFloat(amountRaw.replace(',', '.'));

            if (isNaN(amount) || amount <= 0) {
                return interaction.reply({
                    content: 'Podaj poprawną kwotę, np. `10`.',
                    ephemeral: true
                });
            }

            let modeName;
            let rate;

            if (interaction.customId === 'calculator_modal_ana-lf') {
                modeName = 'Anarchia LF';
                rate = amount > 50 ? 8000 : 7700;
            }

            if (interaction.customId === 'calculator_modal_strychamc') {
                modeName = 'StrychaMC';
                rate = 10000;
            }

            const result = Math.floor(amount * rate);

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('🧮 HORUS SHOP • WYNIK KALKULATORA')
                .setDescription(
                    `**Tryb:** ${modeName}\n` +
                    `**Kwota:** ${amount} zł\n` +
                    `**Przelicznik:** 1 zł = ${rate.toLocaleString('pl-PL')}\n\n` +
                    `Otrzymasz: **${result.toLocaleString('pl-PL')}**`
                );

            return interaction.reply({
                embeds: [embed],
                ephemeral: true
            });
        }
    }

    if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'kalkulator') {
            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('🧮 HORUS SHOP • KALKULATOR WALUT')
                .setDescription(
                    `Wybierz tryb poniżej, aby przeliczyć kwotę.\n\n` +
                    `**Anarchia LF:**\n` +
                    `• do 50 zł: 1 zł = 7700\n` +
                    `• powyżej 50 zł: 1 zł = 8000\n\n` +
                    `**StrychaMC:**\n` +
                    `• 1 zł = 10000`
                );

            const menu = new StringSelectMenuBuilder()
                .setCustomId('calculator_menu')
                .setPlaceholder('Wybierz tryb...')
                .addOptions(
                    {
                        label: 'Anarchia LF',
                        description: 'Przelicznik Anarchia LF',
                        value: 'ana-lf',
                        emoji: '⚔️'
                    },
                    {
                        label: 'StrychaMC',
                        description: 'Przelicznik StrychaMC',
                        value: 'strychamc',
                        emoji: '🏚️'
                    }
                );

            const row = new ActionRowBuilder().addComponents(menu);

            await interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }

        if (interaction.commandName === 'ustawraport') {
            saveReportChannel(interaction.channel.id);

            await interaction.reply({
                content: `Kanał raportów LC ustawiony na ${interaction.channel}.`,
                ephemeral: true
            });
        }

        if (interaction.commandName === 'testraport') {
            const success = await sendLcReport(interaction.guild, false);

            await interaction.reply({
                content: success
                    ? 'Testowy raport LC został wysłany.'
                    : 'Nie ustawiono kanału raportów. Użyj najpierw /ustawraport na kanale lc-raport.',
                ephemeral: true
            });
        }

        if (interaction.commandName === 'powitania') {
            const banner = interaction.options.getAttachment('banner');

            saveWelcomeSettings(interaction.channel.id, banner.url);

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('👋 HORUS SHOP • POWITANIA')
                .setDescription(
                    `Kanał powitań został ustawiony na ${interaction.channel}.\n\n` +
                    `Banner został zapisany.`
                )
                .setImage(banner.url);

            await interaction.reply({
                embeds: [embed],
                ephemeral: true
            });
        }

        if (interaction.commandName === 'panel') {
            const banner = interaction.options.getAttachment('banner');

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('🛒 HORUS SHOP • TICKETY')
                .setDescription(
                    `Wybierz kategorię poniżej, aby otworzyć ticket.\n\n` +
                    `Support odpowie jak najszybciej.`
                );

            if (banner) {
                embed.setImage(banner.url);
            }

            const menu = new StringSelectMenuBuilder()
                .setCustomId('ticket_menu')
                .setPlaceholder('Wybierz temat zgłoszenia...')
                .addOptions(
                    {
                        label: 'Zakup Waluty',
                        description: 'Ticket do zakupu waluty',
                        value: 'zakup-waluty',
                        emoji: '💸'
                    },
                    {
                        label: 'Zakup Przedmiotów',
                        description: 'Ticket do zakupu itemów',
                        value: 'zakup-przedmiotow',
                        emoji: '📦'
                    },
                    {
                        label: 'Boost / Usługi',
                        description: 'Ticket do usług',
                        value: 'boost-uslugi',
                        emoji: '⚔️'
                    },
                    {
                        label: 'Pomoc / Reklamacja',
                        description: 'Ticket do pomocy lub reklamacji',
                        value: 'pomoc-reklamacja',
                        emoji: '🛠️'
                    }
                );

            const row = new ActionRowBuilder().addComponents(menu);

            await interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }

        if (interaction.commandName === 'weryfikacja') {
            const banner = interaction.options.getAttachment('banner');

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('✅ HORUS SHOP • WERYFIKACJA')
                .setDescription(
                    `Kliknij przycisk poniżej, aby się zweryfikować.\n\n` +
                    `Po kliknięciu otrzymasz rangę **weryfikowany**.`
                )
                .setImage(banner.url);

            const button = new ButtonBuilder()
                .setCustomId('verify_button')
                .setLabel('Zweryfikuj się')
                .setEmoji('✅')
                .setStyle(ButtonStyle.Success);

            const row = new ActionRowBuilder().addComponents(button);

            await interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }

        if (interaction.commandName === 'regulamin') {
            const link = interaction.options.getString('link');
            const banner = interaction.options.getAttachment('banner');

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('📜 HorusShop × REGULAMIN')
                .setDescription(
                    `• 📜 Aby zapoznać się z regulaminem, kliknij przycisk poniżej.`
                )
                .setImage(banner.url);

            const button = new ButtonBuilder()
                .setLabel('Kliknij tutaj, aby zapoznać się z regulaminem.')
                .setStyle(ButtonStyle.Link)
                .setURL(link);

            const row = new ActionRowBuilder().addComponents(button);

            await interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }

        if (interaction.commandName === 'legitcheck') {
            const kwota = interaction.options.getString('kwota');
            const metoda = interaction.options.getString('metoda');
            const tryb = interaction.options.getString('tryb');

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('✅ HorusShop × LEGIT CHECK')
                .setDescription(
                    `• ⚡ Potwierdź naszą legitność!\n\n` +
                    `Jesteśmy legit?\n\n` +
                    `**Kwota:** ${kwota}\n` +
                    `**Metoda:** ${metoda}\n` +
                    `**Tryb:** ${tryb}`
                );

            await interaction.reply({ embeds: [embed] });
        }

        if (interaction.commandName === 'legitka') {
            const kwota = interaction.options.getString('kwota');
            const metoda = interaction.options.getString('metoda');
            const tryb = interaction.options.getString('tryb');
            const ss = interaction.options.getAttachment('ss');

            const numer = getNextLegitNumber();
            addLegitTransaction(kwota);

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('✅ HorusShop × LEGIT CHECK')
                .setDescription(
                    `• ⚡ Dokonaliśmy transakcji!\n\n` +
                    `**Numer:** #${numer}\n` +
                    `**Kwota:** ${kwota}\n` +
                    `**Metoda:** ${metoda}\n` +
                    `**Tryb:** ${tryb}`
                )
                .setImage(ss.url);

            await interaction.reply({ embeds: [embed] });
        }
    }

    if (interaction.isStringSelectMenu()) {
        if (interaction.customId === 'calculator_menu') {
            const mode = interaction.values[0];

            const modal = new ModalBuilder()
                .setCustomId(`calculator_modal_${mode}`)
                .setTitle('Kalkulator walut');

            const amountInput = new TextInputBuilder()
                .setCustomId('amount')
                .setLabel('Wpisz kwotę w zł')
                .setPlaceholder('Np. 10')
                .setRequired(true)
                .setStyle(TextInputStyle.Short);

            const row = new ActionRowBuilder().addComponents(amountInput);

            modal.addComponents(row);

            return interaction.showModal(modal);
        }

        if (interaction.customId === 'ticket_menu') {
            const category = interaction.values[0];
            const username = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '');

            const existing = interaction.guild.channels.cache.find(
                channel => channel.name === `ticket-${username}`
            );

            if (existing) {
                return interaction.reply({
                    content: `Masz już otwarty ticket: ${existing}`,
                    ephemeral: true
                });
            }

            const channel = await interaction.guild.channels.create({
                name: `ticket-${username}`,
                type: ChannelType.GuildText,
                permissionOverwrites: [
                    {
                        id: interaction.guild.id,
                        deny: [PermissionFlagsBits.ViewChannel]
                    },
                    {
                        id: interaction.user.id,
                        allow: [
                            PermissionFlagsBits.ViewChannel,
                            PermissionFlagsBits.SendMessages,
                            PermissionFlagsBits.ReadMessageHistory
                        ]
                    },
                    {
                        id: client.user.id,
                        allow: [
                            PermissionFlagsBits.ViewChannel,
                            PermissionFlagsBits.SendMessages,
                            PermissionFlagsBits.ManageChannels,
                            PermissionFlagsBits.ReadMessageHistory
                        ]
                    }
                ]
            });

            const embed = new EmbedBuilder()
                .setColor(0x4b465f)
                .setTitle('🛒 HORUS SHOP • TICKET')
                .setDescription(
                    `Witaj ${interaction.user}!\n\n` +
                    `**Kategoria:** ${category}\n\n` +
                    `Opisz dokładnie, czego potrzebujesz.\n` +
                    `Support odpowie jak najszybciej.`
                );

            const closeButton = new ButtonBuilder()
                .setCustomId('close_ticket')
                .setLabel('Zamknij ticket')
                .setEmoji('🔒')
                .setStyle(ButtonStyle.Danger);

            const row = new ActionRowBuilder().addComponents(closeButton);

            await channel.send({
                content: `${interaction.user}`,
                embeds: [embed],
                components: [row]
            });

            await interaction.reply({
                content: `Ticket został utworzony: ${channel}`,
                ephemeral: true
            });
        }
    }

    if (interaction.isButton()) {
        if (interaction.customId === 'verify_button') {
            const role = interaction.guild.roles.cache.find(
                r => r.name === 'weryfikowany'
            );

            if (!role) {
                return interaction.reply({
                    content: 'Nie znaleziono roli **weryfikowany**.',
                    ephemeral: true
                });
            }

            if (interaction.member.roles.cache.has(role.id)) {
                return interaction.reply({
                    content: 'Jesteś już zweryfikowany.',
                    ephemeral: true
                });
            }

            await interaction.member.roles.add(role);

            return interaction.reply({
                content: 'Zostałeś zweryfikowany i otrzymałeś rangę **weryfikowany**.',
                ephemeral: true
            });
        }

        if (interaction.customId === 'close_ticket') {
            await interaction.reply({
                content: 'Ticket zostanie zamknięty za 5 sekund...',
                ephemeral: true
            });

            setTimeout(() => {
                interaction.channel.delete().catch(() => {});
            }, 5000);
        }
    }
});

client.login(process.env.TOKEN);