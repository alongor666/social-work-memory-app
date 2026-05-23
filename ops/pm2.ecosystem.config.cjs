module.exports = {
  apps: [
    {
      name: 'social-work-memory-app',
      script: 'dist/server/server/app.js',
      cwd: '/opt/social-work-memory-app/current',
      instances: 1,
      exec_mode: 'fork',
      env_production: {
        NODE_ENV: 'production',
        PORT: '3100',
        DATA_DIR: '/var/lib/social-work-memory-app',
        CORS_ORIGIN: 'https://social-work.cretvalu.com,https://chexian.cretvalu.com',
      },
      error_file: '/var/log/social-work-memory-app/error.log',
      out_file: '/var/log/social-work-memory-app/out.log',
      time: true,
    },
  ],
};
