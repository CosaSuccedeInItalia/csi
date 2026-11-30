CREATE TABLE "camera_staff_observation" (
    "reference_date" DATE NOT NULL,
    "scope" TEXT NOT NULL,
    "count" INTEGER NOT NULL CHECK ("count" > 0),
    "source_url" TEXT NOT NULL,
    CONSTRAINT "camera_staff_observation_pkey" PRIMARY KEY ("reference_date", "scope")
);

INSERT INTO "camera_staff_observation" ("reference_date", "scope", "count", "source_url") VALUES
    ('2017-12-31', 'total', 1137, 'https://conoscere.camera.it/sites/conoscere/files/inline-files/original_RSA_2022_per_web.pdf#page=16'),
    ('2018-12-31', 'total', 1073, 'https://conoscere.camera.it/sites/conoscere/files/inline-files/RSA2025_V8_WEB.pdf#page=23'),
    ('2022-12-31', 'total', 1025, 'https://conoscere.camera.it/sites/conoscere/files/inline-files/original_RSA_2022_per_web.pdf#page=16'),
    ('2023-02-01', 'permanent', 1014, 'https://trasparenza.camera.it/sites/trasparenza/files/inline-files/original_spese_e_trasparenza_al_01_02_2023.pdf#page=13'),
    ('2023-12-31', 'total', 1022, 'https://conoscere.camera.it/sites/conoscere/files/inline-files/RSA2025_V8_WEB.pdf#page=23'),
    ('2024-12-31', 'total', 1043, 'https://conoscere.camera.it/sites/conoscere/files/inline-files/RSA2025_V8_WEB.pdf#page=23'),
    ('2025-12-31', 'total', 1132, 'https://conoscere.camera.it/sites/conoscere/files/inline-files/RSA2025_V8_WEB.pdf#page=23');
