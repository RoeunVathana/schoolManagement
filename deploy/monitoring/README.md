# CampusFlow VPS monitoring

The RackNerd VPS runs `campusflow-monitor.timer`, which invokes the monitor every five minutes. It checks:

- the public website, API health endpoint, and logo asset;
- Nginx, Docker, UFW, and the Fail2Ban SSH jail;
- the CampusFlow frontend, backend, and PostgreSQL containers;
- root filesystem usage (warning threshold: 85%).

State changes are written to the system journal with the `campusflow-monitor` tag. The monitor does not read the application `.env` file. Telegram alerts are disabled by default in `/etc/campusflow-monitor.env`; enable them only after revoking any previously exposed bot token and creating a replacement in BotFather.

Useful commands on the VPS:

```bash
systemctl status campusflow-monitor.timer
systemctl start campusflow-monitor.service
journalctl -u campusflow-monitor.service -n 50 --no-pager
```
