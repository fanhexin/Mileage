namespace ConnectivityConstants;

public struct BC2Data
{
	public SteerDirectionStatus buttonData;

	public int lastPlusCount;

	public int lastMinusCount;

	public bool isLongPress;

	public void Initialize()
	{
		buttonData = SteerDirectionStatus.DIR_STRAIGHT;
		lastPlusCount = (lastMinusCount = 0);
		isLongPress = false;
	}
}
