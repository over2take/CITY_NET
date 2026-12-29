# Security

## Reporting a problem

Please don't open a public issue for a security problem: it tells everyone before there is a fix.

Use **Report a vulnerability** on the repo's [Security tab](https://github.com/over2take/CITY_NET/security). Only the maintainers can see
it. If the button isn't there, open an issue that says only that you have a security problem to report, with no details, and a
maintainer will arrange somewhere private.

It helps to say:

- the version, shown at the bottom of the sidebar, and how it was installed (Docker or by hand);
- the steps that show the problem, and what someone could do with it;
- whether they need to be signed in, and as a player or the GM.

CITY_NET is looked after by volunteers in their own time. We will answer as soon as we can, keep you posted, and credit you in the
release notes if you would like that. Please give us a fair chance to release a fix before writing about it.

## Which versions get fixes

The latest release. If you are behind, updating comes first: see [UPGRADE.md](UPGRADE.md).

## Running your own server

- Set your own `ADMIN_PASS` and `JWT_SECRET`. Never leave the ones in the example file.
- Turn on `SECURE_MODE` for a server people reach over the internet, so everyone has an account you approve.
- Try things out on a server of your own, never on someone else's.
