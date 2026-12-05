from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('home', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='communityhubsettings',
            name='facebook_url',
            field=models.URLField(blank=True, help_text='Paste the official Facebook page URL shown on the poster.'),
        ),
    ]
