# starship prompt (theme in ~/.config/starship.toml), installed by the Unsiria pack.
if status is-interactive; and command -q starship; and not set -q STARSHIP_SHELL
    starship init fish | source
end
