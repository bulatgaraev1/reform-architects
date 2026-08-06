-- ============================================================
-- Reform Architects — новые поля таблицы `leads` под посадочную
-- страницу для девелоперов (/developers/spaces/).
--
-- НЕ ВЫПОЛНЕНО АВТОМАТИЧЕСКИ. Запустить вручную в phpMyAdmin
-- на базе u3552680_reform_leads.
--
-- Что уже есть и НЕ требует изменений:
--   company        — используется формой как есть
--   utm_source / utm_medium / utm_campaign / utm_term / utm_content
--   utm_page       — играет роль page_url
--   form_type      — различает private / developer / family / developers_lp
--
-- Чего не хватает — добавляется ниже.
--
-- Пока эти колонки не добавлены, сайт продолжает работать:
-- lead.php пытается записать расширенный набор полей и при ошибке
-- молча откатывается на базовый INSERT. То есть лид не теряется,
-- но поля «узел» и «комментарий» в БД не сохранятся — они всё равно
-- придут в Telegram и на почту. После выполнения этого файла
-- расширенная запись заработает сама, без правок кода.
-- ============================================================

ALTER TABLE `leads`
  ADD COLUMN `source`    VARCHAR(50)  NULL DEFAULT NULL COMMENT 'Метка источника формы, напр. developers' AFTER `form_type`,
  ADD COLUMN `node_type` VARCHAR(100) NULL DEFAULT NULL COMMENT 'Какой узел интересен (посадочная девелоперов)' AFTER `project_type`,
  ADD COLUMN `comment`   TEXT         NULL              COMMENT 'Свободный комментарий из формы' AFTER `contact`;

-- Необязательно, но удобно для выборок по кампании:
-- ALTER TABLE `leads` ADD INDEX `idx_leads_source` (`source`);
-- ALTER TABLE `leads` ADD INDEX `idx_leads_form_type` (`form_type`);

-- Проверка после применения:
-- SHOW COLUMNS FROM `leads` LIKE 'source';
-- SHOW COLUMNS FROM `leads` LIKE 'node_type';
-- SHOW COLUMNS FROM `leads` LIKE 'comment';

-- Выборка лидов с посадочной:
-- SELECT id, created_at, name, company, contact, node_type, comment,
--        utm_source, utm_medium, utm_campaign, utm_page
-- FROM `leads`
-- WHERE form_type = 'developers_lp'
-- ORDER BY created_at DESC;
