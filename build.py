import os
import subprocess
import sys


def main():
    if os.environ.get('VERCEL_ENV') != 'production':
        print('Skipping database migrations outside a Vercel production build.')
        return

    if not os.environ.get('DATABASE_URL'):
        raise RuntimeError('DATABASE_URL must be configured for Vercel Production builds.')

    subprocess.run(
        [sys.executable, 'manage.py', 'migrate', '--noinput'],
        check=True,
    )


if __name__ == '__main__':
    main()
