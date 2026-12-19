exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE public.transaction_uploads
      ALTER COLUMN uploaded_by DROP NOT NULL;

    ALTER TABLE public.transaction_uploads
      ADD COLUMN IF NOT EXISTS uploaded_by_name TEXT;

    UPDATE public.transaction_uploads u
    SET uploaded_by_name = COALESCE(u.uploaded_by_name, usr.name, usr.email)
    FROM public.users usr
    WHERE u.uploaded_by = usr.id;

    ALTER TABLE public.transaction_uploads
      DROP CONSTRAINT IF EXISTS transaction_uploads_uploaded_by_fkey,
      ADD CONSTRAINT transaction_uploads_uploaded_by_fkey
        FOREIGN KEY (uploaded_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE public.transaction_uploads
      DROP CONSTRAINT IF EXISTS transaction_uploads_uploaded_by_fkey,
      ADD CONSTRAINT transaction_uploads_uploaded_by_fkey
        FOREIGN KEY (uploaded_by)
        REFERENCES public.users(id)
        ON DELETE RESTRICT;
  `);
};