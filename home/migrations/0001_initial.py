from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name='CommunityHubSettings',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('telegram_url', models.URLField(blank=True)),
                ('discord_url', models.URLField(blank=True)),
                ('discord_joining_fee', models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True)),
                ('discord_fee_currency', models.CharField(default='KES', max_length=8)),
                ('tiktok_url', models.URLField(blank=True)),
                ('broker_name', models.CharField(blank=True, max_length=120)),
                ('broker_url', models.URLField(blank=True)),
                ('broker_disclosure', models.TextField(blank=True)),
                ('broker_features', models.TextField(blank=True, help_text='One feature per line. Avoid unverified claims.')),
                ('is_published', models.BooleanField(default=False)),
            ],
            options={
                'verbose_name': 'Community and partner settings',
                'verbose_name_plural': 'Community and partner settings',
            },
        ),
        migrations.CreateModel(
            name='MemberTestimonial',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=100)),
                ('location', models.CharField(blank=True, max_length=100)),
                ('quote', models.TextField()),
                ('display_order', models.PositiveIntegerField(default=0)),
                ('is_published', models.BooleanField(default=False)),
            ],
            options={
                'verbose_name': 'Member testimonial',
                'verbose_name_plural': 'Member testimonials',
                'ordering': ('display_order', 'id'),
            },
        ),
    ]
