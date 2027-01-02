#!/bin/sh
# Rebuilds a car model: tools/vehicles/build.sh c300-w206
# Needs python3 with numpy and scipy, and Blender 4.5. Set BLENDER if it is not on the PATH.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
car=$1
parts=$(mktemp --suffix=.npz)
trap 'rm -f "$parts"' EXIT
mkdir -p "$here/../../public/vehicles"
python3 "$here/$car/build.py" "$parts"
"${BLENDER:-blender}" -b --python-exit-code 1 -P "$here/assemble.py" -- "$parts" "$here/../../public/vehicles/$car.glb"
