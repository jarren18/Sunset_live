-- The big text on the main background (主背景). Empty means the default, 夕阳清唱. The small text is libraries.name.
ALTER TABLE libraries ADD COLUMN title TEXT NOT NULL DEFAULT '';
