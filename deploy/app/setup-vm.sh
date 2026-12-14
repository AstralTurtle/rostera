#!/bin/sh
# One-time setup for a fresh Ubuntu app VM: Docker, and swap so the small
# free-tier sizes (1 GB) don't run out of memory. Run it on the VM:
#   ssh <user>@<vm> 'sh -s' < deploy/app/setup-vm.sh
# then log out and back in so the docker group applies.
set -eu

if ! command -v docker >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER"

if [ ! -f /swapfile ]; then
    sudo fallocate -l 2G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile
    sudo swapon /swapfile
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

mkdir -p ~/rostera/deploy/app
echo "Done. Log out and back in, then put the .env in ~/rostera/deploy/app/."
