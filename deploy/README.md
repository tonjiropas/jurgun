# Hosting on a small server

`app.tgz` is the built game (made by `sh deploy/build.sh`). Pictures come from `public/`.

On the server, the game lives in `/opt/jurgun` and runs as the `jurgun` systemd service on
port 3000, behind nginx. Restarting the service ends any games in progress.

    tar xzf deploy/app.tgz -C /opt/jurgun
    cp -r public /opt/jurgun/
    cd /opt/jurgun && npm ci --omit=dev --omit=optional
    systemctl restart jurgun
