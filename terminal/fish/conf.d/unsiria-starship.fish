# Prompt starship (thème dans ~/.config/starship.toml), posé par le pack Unsiria.
if status is-interactive; and command -q starship; and not set -q STARSHIP_SHELL
    starship init fish | source
end
