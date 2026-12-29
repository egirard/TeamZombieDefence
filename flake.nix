{
  description = "Team Zombie Defence development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { nixpkgs, flake-utils, ... }:
    flake-utils.lib.eachDefaultSystem (system:
      let pkgs = import nixpkgs { inherit system; };
      in {
        devShells.default = pkgs.mkShell {
          # `jdk` runs the Firebase emulators (Auth and Firestore) that the scenarios and the rules tests use.
          packages = with pkgs; [ bun git jdk ];
          shellHook = ''
            # Keep Playwright browser downloads stable across `nix develop --command` invocations.
            export XDG_CACHE_HOME="$PWD/.cache"
            echo "Team Zombie Defence dev shell: bun $(bun --version)"
          '';
        };
      });
}
