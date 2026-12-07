# Moss & Spark

Атмосферна платформена игра за браузър, изградена с **Phaser 4.2.1** и Arcade Physics.

## Стартиране локално

От тази директория:

```sh
python3 -m http.server 5173 --directory dist
```

Отвори http://localhost:5173. Не е необходима инсталация на npm пакети или компилиране. Phaser е включен локално в `dist/vendor/`, а графиката и звукът се генерират от кода. Шрифтовете са от Google Fonts с резервни системни шрифтове.

## React portal и Java login backend

React frontend е в отделната директория `frontend/`. Java authentication backend е в `server/`.

```sh
npm install --prefix frontend
npm run frontend:build
npm run server:start
```

След това отворете `http://localhost:8080`. За React development server стартирайте `npm run frontend:dev` и отворете `http://localhost:5173`; той проксира `/api` към Java backend-а на порт 8080.

## Управление

- A / D или стрелки: движение
- Space / W / нагоре: скок; натисни отново за двоен скок
- Shift / X: тласък, възстановява се при приземяване
- Esc: пауза
- M: звук
- F: цял екран
- Телефон: екранни бутони за движение, скок и тласък

Три ръчно подредени нива, 65 кристала, противници, бодли и контролни точки. Противниците могат да се победят със скок отгоре или с тласък. Всеки свят започва с три живота. Най-доброто завършено приключение се пази в localStorage.

## Файлове

- `dist/index.html`, `dist/hub.css`, `dist/hub.js`: начална страница и каталог с игрите
- `dist/games/moss-and-spark/`: Moss & Spark — сцена, нива, графика и стилове
- `dist/games/neon-snake/`: Neon Snake
- `dist/games/orbit-breaker/`: Orbit Breaker
- `dist/games/ufo-patrol/`: UFO Patrol — събиране на искри и избягване на астероиди
- `dist/games/tidy-bot/`: Night Shift — 3D супермаркет върху голям под, фиксирана камера от трето лице, въртяща се четка и цял екран; Three.js се зарежда от jsDelivr
- `dist/games/online-chess/`: онлайн шах, приятели, предизвикателства и чат
- `dist/vendor/phaser.min.js`: споделена библиотека Phaser 4.2.1 (MIT)
- `supabase/schema.sql`: таблици, RLS правила и функции за онлайн режима
- `supabase/functions/play-chess-move`: сървърна проверка на шахматните ходове

Официална библиотека: https://phaser.io/download/phaser4

## Проверки

`npm run check` проверява синтаксиса. `npm test` изпълнява игровия update с действителната Group имплементация от включения Phaser 4.2.1 и проверява движение, скок, патрулиране на противниците и пауза.

## Настройка на онлайн шаха

1. В `dist/games/online-chess/online-config.js` въведи Supabase Project URL и публичния publishable/anon key. Този ключ е за браузъра; никога не поставяй `service_role` ключ там.
2. Изпълни `supabase/schema.sql` през Supabase SQL Editor.
3. Активирай Google в Supabase Authentication → Providers и добави URL-а на `/games/online-chess/` в разрешените redirect URLs.
4. Публикувай Edge Function с `supabase functions deploy play-chess-move`. Увери се, че `SUPABASE_URL`, `SUPABASE_ANON_KEY` и `SUPABASE_SERVICE_ROLE_KEY` са налични като server-side secrets за функцията; не изпращай service-role ключ към браузъра.
5. Стартирай сайта и отвори `/games/online-chess/`. Потребителите могат да се регистрират, добавят приятели, изпращат шахматни покани и да разговарят в личен чат.
