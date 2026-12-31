#!/usr/bin/env sh
set -e

php artisan storage:link --force || true
php artisan config:clear
php artisan config:cache
php artisan route:cache || true

exec apache2-foreground