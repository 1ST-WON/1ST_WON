CREATE TEMP TABLE project_profiles (
    stage INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 4), code TEXT NOT NULL,
    title TEXT NOT NULL UNIQUE, summary TEXT NOT NULL, purpose TEXT NOT NULL,
    PRIMARY KEY (stage, code)
);
\copy project_profiles FROM 'project_profiles.tsv' WITH (FORMAT csv, DELIMITER E'\t', HEADER true)

CREATE TEMP TABLE company_names (
    stage INTEGER NOT NULL,
    code TEXT NOT NULL,
    rehearsal TEXT NOT NULL UNIQUE,
    judging TEXT NOT NULL UNIQUE,
    PRIMARY KEY (stage, code),
    FOREIGN KEY (stage, code) REFERENCES project_profiles
);
\copy company_names FROM 'showcase-companies.tsv' WITH (FORMAT csv, DELIMITER E'\t', HEADER true)
