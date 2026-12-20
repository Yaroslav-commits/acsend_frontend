# ASCEND · сайт игры (Telegram Mini App)

Статический сайт для GitHub Pages. Вся логика на сервере, здесь только интерфейс.

## Запуск на GitHub Pages
1. Создай репозиторий (например `ascend`) и залей в его **корень** всё содержимое архива.
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch → main / (root) → Save.**
3. Через минуту сайт будет по адресу `https://<ник>.github.io/<репозиторий>/`.
   Этот адрес впиши на bothost в переменную `WEBAPP_URL`.

## Подключить к API
Открой `config.js` и впиши адрес бэкенда с bothost:
```js
window.ASCEND_CONFIG = {
  API_URL: "https://<id>.bothost.ru",
  VERSION: "2.0",
};
```
Сохрани и запушь. Без этого игра покажет «Не указан адрес API».

Для проверки без правки файла: `https://<ник>.github.io/<репозиторий>/?api=https://<id>.bothost.ru`

## Арты
Картинки 3:4 (600×800, webp/png) кладутся в `art/`. Путь прописывается на бэкенде в `app/content.py`, например `art="art/ren_1.webp"`.

## Файлы
- `config.js` — адрес API
- `app.js` — экраны, бой, анимации
- `fx.js` — эффекты и звуки
- `oc3d.js` + `vendor/` — 3D-конструктор бойца (three.js)
- `style.css` — дизайн
