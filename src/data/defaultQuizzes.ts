import type { QuizPack } from '../types/game';

/** 3 vestavěné kvízové sady po 8 otázkách (mix A/B/C/D, Pravda/Mýtus a číselný odhad). */
export const DEFAULT_QUIZZES: QuizPack[] = [
  {
    id: 'builtin-hardware',
    title: 'Hardware a počítače',
    subject: 'Informatika',
    description:
      'Procesory, paměti RAM, SSD disky, grafické karty a binární základy pro 2. stupeň ZŠ i SŠ.',
    author: 'Výchozí sada',
    isBuiltIn: true,
    createdAt: 1735000000000,
    questions: [
      {
        id: 'hw-1',
        type: 'mcq',
        prompt: 'Která součástka počítače se označuje jako jeho „mozek“ a vykonává instrukce programů?',
        options: ['Procesor (CPU)', 'Zdroj (PSU)', 'Pevný disk (HDD)', 'Síťová karta'],
        correctIndex: 0,
        explanation:
          'Procesor (CPU – Central Processing Unit) provádí výpočty a řídí chod celého počítače.',
      },
      {
        id: 'hw-2',
        type: 'truefalse',
        prompt: 'Data uložená v operační paměti RAM zůstanou zachována i po úplném vypnutí počítače.',
        correctBool: false,
        explanation:
          'Mýtus! RAM je volatilní (dočasná) paměť – po odpojení napájení se její obsah vymaže.',
      },
      {
        id: 'hw-3',
        type: 'slider',
        prompt: 'Kolik bitů tvoří přesně jeden bajt (1 B)?',
        min: 1,
        max: 32,
        step: 1,
        unit: 'bitů',
        correctNumber: 8,
        tolerance: 1,
        explanation: '1 bajt (Byte) se skládá z přesně 8 bitů, což umožňuje zakódovat 256 různých hodnot.',
      },
      {
        id: 'hw-4',
        type: 'mcq',
        prompt: 'Proč jsou moderní SSD disky výrazně rychlejší a tišší než klasické HDD?',
        options: [
          'Mají rychlejší magnetické plotny',
          'Neobsahují žádné pohyblivé mechanické části',
          'Používají laserové čtení jako DVD',
          'Fungují pouze při připojení k internetu',
        ],
        correctIndex: 1,
        explanation:
          'SSD ukládá data do flash paměťových čipů bez rotujících ploten a čtecích hlaviček.',
      },
      {
        id: 'hw-5',
        type: 'mcq',
        prompt: 'Která jednotka udává taktovací frekvenci moderního procesoru?',
        options: ['Megapixely (Mpx)', 'Gigahertzy (GHz)', 'Decibely (dB)', 'Volty (V)'],
        correctIndex: 1,
        explanation:
          'Frekvence procesoru se udává v gigahertzech (GHz) – 1 GHz znamená miliardu taktů za sekundu.',
      },
      {
        id: 'hw-6',
        type: 'truefalse',
        prompt: 'Grafická karta (GPU) má tisíce jednodušších výpočetních jader vhodných pro paralelní výpočty a 3D grafiku.',
        correctBool: true,
        explanation:
          'Pravda! Díky masivnímu paralelismu se GPU kromě her skvěle hodí i pro střih videa a AI.',
      },
      {
        id: 'hw-7',
        type: 'slider',
        prompt: 'Jaká je přibližná bezpečná maximální provozní teplota moderního CPU v plné zátěži (než začne snižovat výkon)?',
        min: 30,
        max: 150,
        step: 5,
        unit: '°C',
        correctNumber: 95,
        tolerance: 10,
        explanation:
          'Většina moderních procesorů má tepelnou hranici (TjMax) kolem 90–100 °C, poté spustí ochranu (thermal throttling).',
      },
      {
        id: 'hw-8',
        type: 'mcq',
        prompt: 'Který z následujících konektorů je oboustranný a dokáže přenášet data, obraz i napájení zároveň?',
        options: ['VGA', 'PS/2', 'USB-C', 'Jack 3,5 mm'],
        correctIndex: 2,
        explanation:
          'USB-C je oboustranný konektor podporující rychlý přenos dat, video výstup i rychlé nabíjení (Power Delivery).',
      },
    ],
  },
  {
    id: 'builtin-cybersec',
    title: 'Kyberbezpečnost',
    subject: 'Informatika',
    description:
      'Silná hesla, phishing, dvoufázové ověření, ransomware a bezpečný pohyb na internetu.',
    author: 'Výchozí sada',
    isBuiltIn: true,
    createdAt: 1735000001000,
    questions: [
      {
        id: 'cs-1',
        type: 'mcq',
        prompt: 'Jak se nazývá podvodný e-mail nebo SMS, která se vydává za banku či poštu a snaží se vylákat vaše přihlašovací údaje?',
        options: ['Phishing', 'Streaming', 'Overclocking', 'Rendering'],
        correctIndex: 0,
        explanation:
          'Phishing („rybaření“) cílí na důvěřivost uživatelů a láká z nich hesla nebo čísla platebních karet.',
      },
      {
        id: 'cs-2',
        type: 'truefalse',
        prompt: 'Ransomware je škodlivý program, který zašifruje soubory v počítači a požaduje výkupné za jejich odemčení.',
        correctBool: true,
        explanation:
          'Pravda! Nejlepší obranou proti ransomwaru jsou pravidelné offline zálohy a aktualizovaný systém.',
      },
      {
        id: 'cs-3',
        type: 'slider',
        prompt: 'Jaká je doporučená minimální délka bezpečného hesla (nebo heslové fráze) v roce 2026?',
        min: 4,
        max: 24,
        step: 1,
        unit: 'znaků',
        correctNumber: 12,
        tolerance: 2,
        explanation:
          'Bezpečnostní experti doporučují alespoň 12 až 16 znaků – délka chrání před útoky hrubou silou lépe než složitost krátkého hesla.',
      },
      {
        id: 'cs-4',
        type: 'mcq',
        prompt: 'Co znamená zkratka 2FA (dvoufázové ověření)?',
        options: [
          'Zadání hesla dvakrát za sebou',
          'Přihlášení pomocí hesla a druhého nezávislého faktoru (např. aplikace v mobilu)',
          'Sdílení účtu mezi dvěma uživateli',
          'Zálohování dat na dva disky',
        ],
        correctIndex: 1,
        explanation:
          '2FA kombinuje něco, co znáte (heslo), s něčím, co máte (mobil/klíč) nebo čím jste (otisk prstu).',
      },
      {
        id: 'cs-5',
        type: 'truefalse',
        prompt: 'Pokud webová stránka používá HTTPS a zobrazuje zámek v prohlížeči, znamená to automaticky, že není podvodná.',
        correctBool: false,
        explanation:
          'Mýtus! HTTPS šifruje komunikaci mezi vámi a serverem, ale i podvodné phishingové weby dnes běžně používají HTTPS.',
      },
      {
        id: 'cs-6',
        type: 'mcq',
        prompt: 'Které z následujících hesel je nejodolnější proti prolomení hrubou silou (brute-force)?',
        options: ['12345678', 'Karel2010', 'Modry-Kaktus-Leta-94!', 'qwertyuiop'],
        correctIndex: 2,
        explanation:
          'Dlouhá heslová fráze složená z nesouvisejících slov, číslic a symbolů má obrovský počet kombinací a přitom se snadno pamatuje.',
      },
      {
        id: 'cs-7',
        type: 'slider',
        prompt: 'Kolik záloh doporučuje zlaté pravidlo zálohování „3-2-1“? Kolik kopií dat celkem máte mít?',
        min: 1,
        max: 10,
        step: 1,
        unit: 'kopie',
        correctNumber: 3,
        tolerance: 0,
        explanation:
          'Pravidlo 3-2-1: mějte 3 kopie dat, na 2 různých typech médií a alespoň 1 kopii mimo domov (např. v cloudu).',
      },
      {
        id: 'cs-8',
        type: 'mcq',
        prompt: 'Co je nejlepší udělat jako první, když na veřejné Wi-Fi v kavárně potřebujete zadat citlivé údaje?',
        options: [
          'Vypnout antivirus, aby nebrzdil síť',
          'Použít mobilní data nebo spolehlivou VPN',
          'Otevřít stránku v anonymním okně – to šifruje Wi-Fi',
          'Snížit jas displeje',
        ],
        correctIndex: 1,
        explanation:
          'Mobilní data nebo VPN ochrání přenos před odposlechem na nezabezpečené veřejné síti. Anonymní režim síť nešifruje.',
      },
    ],
  },
  {
    id: 'builtin-networks',
    title: 'Internet a sítě',
    subject: 'Informatika',
    description:
      'IP adresy, DNS, Wi-Fi, optické kabely, protokoly a jak data cestují po celé planetě.',
    author: 'Výchozí sada',
    isBuiltIn: true,
    createdAt: 1735000002000,
    questions: [
      {
        id: 'net-1',
        type: 'mcq',
        prompt: 'K čemu slouží v internetu služba DNS (Domain Name System)?',
        options: [
          'Zrychluje grafiku ve hrách',
          'Překládá čitelné doménové názvy (např. seznam.cz) na IP adresy',
          'Blokuje všechny reklamy v prohlížeči',
          'Vyrábí elektřinu pro servery',
        ],
        correctIndex: 1,
        explanation:
          'DNS funguje jako telefonní seznam internetu – převádí lidsky čitelné adresy na číselné IP adresy serverů.',
      },
      {
        id: 'net-2',
        type: 'truefalse',
        prompt: 'Většina mezikontinentálního internetového provozu dnes putuje přes podmořské optické kabely, nikoli přes satelity.',
        correctBool: true,
        explanation:
          'Pravda! Více než 95 % světového datového provozu mezi kontinenty prochází optickými kabely na dně oceánů.',
      },
      {
        id: 'net-3',
        type: 'slider',
        prompt: 'Který standardní port používá zabezpečený webový protokol HTTPS?',
        min: 20,
        max: 1000,
        step: 1,
        unit: '',
        correctNumber: 443,
        tolerance: 30,
        explanation:
          'Protokol HTTPS standardně komunikuje na portu 443 (zatímco nezabezpečené HTTP používá port 80).',
      },
      {
        id: 'net-4',
        type: 'mcq',
        prompt: 'Jak se nazývá zařízení v domácí síti, které směruje datové pakety mezi lokální sítí a internetem?',
        options: ['Router (směrovač)', 'Skener', 'Reproduktor', 'Webkamera'],
        correctIndex: 0,
        explanation:
          'Router propojuje domácí zařízení (přes Wi-Fi i kabel) s poskytovatelem internetu a řídí cestu paketů.',
      },
      {
        id: 'net-5',
        type: 'mcq',
        prompt: 'Který údaj při hraní online her měří odezvu (zpoždění) mezi vaším počítačem a herním serverem?',
        options: ['Rozlišení (DPI)', 'Ping (latence v ms)', 'Kapacita (TB)', 'Kontrast'],
        correctIndex: 1,
        explanation:
          'Ping udává čas v milisekundách, za který paket dorazí k serveru a zpět. Čím nižší ping, tím plynulejší reakce.',
      },
      {
        id: 'net-6',
        type: 'truefalse',
        prompt: 'IPv4 adresa má k dispozici neomezené množství unikátních kombinací pro všechna budoucí zařízení.',
        correctBool: false,
        explanation:
          'Mýtus! 32bitové IPv4 nabízí jen asi 4,3 miliardy adres, proto svět přechází na 128bitový protokol IPv6.',
      },
      {
        id: 'net-7',
        type: 'slider',
        prompt: 'V kterém roce vznikl World Wide Web (WWW), který navrhl Tim Berners-Lee v CERNu?',
        min: 1965,
        max: 2015,
        step: 1,
        unit: '',
        correctNumber: 1989,
        tolerance: 3,
        explanation:
          'Tim Berners-Lee předložil návrh World Wide Webu v březnu 1989 v evropském výzkumném centru CERN.',
      },
      {
        id: 'net-8',
        type: 'mcq',
        prompt: 'Jakým způsobem se velký soubor (např. video nebo obrázek) přenáší po internetu?',
        options: [
          'Musí dorazit celý v jediném kuse bez přerušení',
          'Rozdělí se na menší datové pakety, které se u příjemce znovu složí',
          'Převede se na zvukový signál',
          'Pošle se najednou všem počítačům na světě',
        ],
        correctIndex: 1,
        explanation:
          'Protokol TCP/IP rozdělí data na očíslované pakety, zkontroluje jejich doručení a u příjemce je poskládá zpět.',
      },
    ],
  },
];
