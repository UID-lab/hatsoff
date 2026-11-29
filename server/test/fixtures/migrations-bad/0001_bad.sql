-- test fixture: fails half-way, so nothing from it may remain
CREATE TABLE migration_probe_bad (id INT);
SELECT no_such_column FROM pages;
