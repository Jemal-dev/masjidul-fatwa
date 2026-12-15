-- Compatibility follow-up for databases where migration 001 was already
-- applied before members.telegram_chat_id was added to its definition.
-- Requires `members` to exist. Adds only a nullable column and a lookup index.

SET @schema_name = DATABASE();

SET @add_telegram_chat_id_column = IF(
  EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @schema_name
      AND TABLE_NAME = 'members'
      AND COLUMN_NAME = 'telegram_chat_id'
  ),
  'SELECT ''members.telegram_chat_id already exists''',
  'ALTER TABLE `members` ADD COLUMN `telegram_chat_id` varchar(32) DEFAULT NULL'
);
PREPARE add_telegram_chat_id_column_stmt FROM @add_telegram_chat_id_column;
EXECUTE add_telegram_chat_id_column_stmt;
DEALLOCATE PREPARE add_telegram_chat_id_column_stmt;

SET @add_telegram_chat_id_index = IF(
  EXISTS (
    SELECT 1
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = @schema_name
      AND TABLE_NAME = 'members'
      AND INDEX_NAME = 'telegram_chat_id'
  ),
  'SELECT ''members.telegram_chat_id index already exists''',
  'ALTER TABLE `members` ADD INDEX `telegram_chat_id` (`telegram_chat_id`)'
);
PREPARE add_telegram_chat_id_index_stmt FROM @add_telegram_chat_id_index;
EXECUTE add_telegram_chat_id_index_stmt;
DEALLOCATE PREPARE add_telegram_chat_id_index_stmt;
