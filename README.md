# herdr-pi-plugins

My Pi extensions for the Herdr app, in one repository.

| Folder | What | Source |
|---|---|---|
| `herdr-pi-widget` | `/widget`: panels beside Main | this repo |
| `herdr-pi-split` | `/split`: fork a conversation into a new pane | submodule, John Lindquist, MIT |
| `herdr-pi-lab` | `/lab`: test and check agents | submodule, John Lindquist, MIT |
| `herdr-pi-role` | roles for Pi agents | submodule, John Lindquist, MIT |

The three submodules are unchanged copies of the upstream repositories. Their authors and licenses stay with them.

## Clone

```sh
git clone --recurse-submodules https://github.com/rimbener/herdr-pi-plugins
```

Already cloned: `git submodule update --init`.

## Update the submodules

```sh
git submodule update --remote --merge
git add -A && git commit -m "Update submodules"
```

## Install in Pi

```sh
pi install /path/to/herdr-pi-plugins/herdr-pi-widget
pi install /path/to/herdr-pi-plugins/herdr-pi-split
pi install /path/to/herdr-pi-plugins/herdr-pi-lab
pi install /path/to/herdr-pi-plugins/herdr-pi-role
```

Or install each upstream directly: `pi install git:github.com/johnlindquist/herdr-pi-split`.
