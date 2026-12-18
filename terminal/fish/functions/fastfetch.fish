# fastfetch dans un encart à la largeur de la fenêtre (118 colonnes au plus) : config.jsonc écrit
# les bords à la colonne 118, on les ramène à la largeur réelle et on aligne les valeurs à droite.
function fastfetch
    set -l w (math "min($COLUMNS, 118)")
    command fastfetch --pipe false --separator \x1f $argv | LC_ALL=C.UTF-8 gawk -v W=$w -F'\x1f' '
        BEGIN { dash = sprintf("%*s", W - 2, ""); gsub(/ /, "─", dash) }
        { gsub(/\x1b\[118G/, "\x1b[" W "G") }
        /╭─/ { sub(/╭─+╮/, "╭" dash "╮"); print; next }
        /╰─/ { sub(/╰─+╯/, "╰" dash "╯"); print; next }
        NF == 2 { v = $2; gsub(/\x1b\[[0-9;]*m/, "", v); printf "%s\x1b[%dG%s\n", $1, W - 1 - length(v), $2; next }
        1'
end
