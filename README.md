# haxor-clicker-
```html
<!DOCTYPE html>
<html lang=“ru”>
<head>
    <meta charset=“UTF-8”>
    <meta name=“viewport” content=“width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover”>
    <title>TELEGRAM HAXOR CLICKER</title>
    <!— Подключаем скрипт Телеграма для работы с функциями системы (вибрация и т.д.) —>
    <script src=“https://telegram.org/js/telegram-web-app.js”></script>
    <style>
        :root {
            —main-color: #00ff00;
            —bg-color: #0c0c0c;
        }

        body {
            background-color: var(—bg-color);
            color: var(—main-color);
            font-family: ‘Courier New’, Courier, monospace;
            margin: 0;
            padding: env(safe-area-inset-top) 20px env(safe-area-inset-bottom) 20px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
            height: 100vh;
            box-sizing: border-box;
            overflow: hidden;
            user-select: none;
            -webkit-tap-highlight-color: transparent;
        }

        #header {
            text-align: center;
            padding-top: 20px;
        }

        #btc-count {
            font-size: 2.8rem;
            font-weight: bold;
            text-shadow: 0 0 15px var(—main-color);
            margin: 10px 0;
        }

        #income-rate {
            font-size: 1rem;
            color: #008800;
        }

        /* Зона для тапа */
        #tap-zone {
            position: relative;
            width: 220px;
            height: 220px;
            background: radial-gradient(circle, #003300 0%, #000 70%);
            border: 3px solid var(—main-color);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 0 30px rgba(0, 255, 0, 0.2);
            transition: transform 0.05s ease;
        }

        #tap-zone:active {
            transform: scale(0.92);
        }

        #tap-zone i {
            font-size: 1.2rem;
            text-align: center;
            font-style: normal;
        }

        /* Магазин */
        #shop {
            width: 100%;
            display: flex;
            flex-direction: column;
            gap: 12px;
            margin-bottom: 30px;
        }

        .item {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid #333;
            border-radius: 12px;
            padding: 15px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }

        .item.active {
            border-color: var(—main-color);
        }

        .item.disabled {
            opacity: 0.5;
        }

        .item-info b {
            display: block;
            font-size: 1rem;
        }

        .item-info span {
            font-size: 0.8rem;
            color: #888;
        }

        .price {
            font-weight: bold;
            color: var(—main-color);
        }

        /* Анимация вылетающих цифр */
        .pop {
            position: absolute;
            color: white;
            font-weight: bold;
            font-size: 1.5rem;
            pointer-events: none;
            animation: floatUp 0.6s ease-out forwards;
        }

        @keyframes floatUp {
            0% { transform: translateY(0); opacity: 1; }
            100% { transform: translateY(-120px); opacity: 0; }
        }
    </style>
</head>
<body>

    <div id=“header”>
        <div id=“income-rate”>Mining: 0/sec</div>
        <div id=“btc-count”>0</div>
        <div style=“font-size: 0.8rem;”>BITCOINS HACKED</div>
    </div>

    <div id=“ta
