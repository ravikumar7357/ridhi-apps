#!/bin/bash
# Usage (only ever run by the deploy key, as root, through sudo): deploy-flowmerce.sh <image-tag>
# Updates Flowmerce on the Droplet to that image, waits until it says healthy, and goes back to the last good version if it
# isn't healthy in time. Same pattern as /opt/rone/deploy.sh, with a longer wait: a start restores the SEO database from
# Supabase Storage before the app answers.
# There is ONE container, so a deploy stops the old one (with up to 60 s for a last backup of the SEO database) and then starts
# the new one: Flowmerce is unavailable for a few minutes. Do not deploy while someone is editing in SEO & Blog.
# After a good deploy only two versions stay on the disk: this one and the one before it. Each is about 2 GB, and on 23 Dec 2026
# 38 old ones had filled the disk. A clean-up that fails is reported, never undoes the deploy.
set -euo pipefail
[[ "${1:-}" =~ ^[a-zA-Z0-9._-]+$ ]] || { echo "bad tag"; exit 1; }
cd /opt/flowmerce

NEW="$1"
OLD="$(cat .last_good 2>/dev/null || true)"
CONTAINER=flowmerce
REPO=ghcr.io/ravikumar7357/flowmerce
WAIT_SECONDS=300

is_healthy() {
  [ "$(docker inspect --format '{{.State.Health.Status}}' "$CONTAINER" 2>/dev/null)" = "healthy" ]
}

# Only Flowmerce's own versions, never another app's. Without -f, Docker itself refuses to remove one that is in use.
remove_old_versions() {
  local images image
  images="$(docker image ls "$REPO" --format '{{.Repository}}:{{.Tag}}')" || return 1
  for image in $images; do
    case "$image" in
      "$REPO:$NEW" | "$REPO:$OLD" | *"<none>") continue ;;
    esac
    docker image rm "$image" >/dev/null || echo "clean-up: could not remove $image"
  done
}

export IMAGE_TAG="$NEW"
docker compose pull
docker compose up -d

waited=0
until is_healthy; do
  if [ "$waited" -ge "$WAIT_SECONDS" ]; then
    if [ -n "$OLD" ]; then
      IMAGE_TAG="$OLD" docker compose up -d
      echo "failed: not healthy after ${WAIT_SECONDS}s, rolled back to $OLD"
    else
      # First deploy and it never came up: stop it, so a restarting container doesn't eat the Droplet's memory.
      docker compose down
      echo "failed: not healthy after ${WAIT_SECONDS}s, nothing to go back to, so it was stopped"
    fi
    exit 1
  fi
  sleep 5
  waited=$((waited + 5))
done

echo "$NEW" > .last_good
# The same version again (a restart) says nothing about which one came before it, so nothing is removed then.
if [ -n "$OLD" ] && [ "$OLD" != "$NEW" ]; then
  remove_old_versions || echo "clean-up: the old versions could not be listed"
fi
docker image prune -f || echo "clean-up: unnamed images could not be removed"
echo "deployed $NEW"
