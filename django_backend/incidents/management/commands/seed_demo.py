from django.core.management.base import BaseCommand
from incidents.regions import INDIA_REGIONS
from incidents.views import seed_region_into_sqlite


class Command(BaseCommand):
    help = "Seeds clearly labelled Pan-India demonstration data into Django SQLite."

    def add_arguments(self, parser):
        parser.add_argument(
            "--region",
            type=str,
            default="bengaluru",
            choices=list(INDIA_REGIONS.keys()),
            help="India regional corridor to seed into SQLite.",
        )

    def handle(self, *args, **options):
        region_id = options["region"]
        region = seed_region_into_sqlite(region_id)
        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded ResQLink AI SQLite demonstration records for {region['label']}."
            )
        )
